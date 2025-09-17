/**
 * AssetService - Core service for Twibble vocabulary learning app
 * Manages 987-word database with Supabase integration and phonics processing
 * 
 * Features:
 * - Loads consolidated word database from JSON
 * - Integrates phonics chunks from MD file
 * - Provides word lookup with asset URLs
 * - Phonics analysis and chunking
 * - Real API fallback integration (Pixabay + ElevenLabs)
 * - Comprehensive error handling
 * - ES6 module pattern with proper import/export
 */

// Import local API keys
import { API_KEYS, API_CONFIG } from '../config/api-keys.local.js';

class AssetService {
    constructor() {
        this.wordData = null;
        this.phonicsData = null;
        this.metadata = null;
        this.isInitialized = false;
        
        // Cache configuration
        this.cache = {
            enabled: true,
            keyPrefix: 'twibble_cache_',
            version: '1.0',
            maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days in milliseconds
            maxStorageUsage: 0.8, // 80% of localStorage quota
            lruLimit: 1000, // Maximum LRU entries to track
            priorityThresholds: {
                high: 8,     // frequency_score >= 8
                medium: 5,   // frequency_score >= 5 && < 8
                low: 1       // frequency_score >= 1 && < 5
            }
        };
        
        // Cache state tracking
        this.cacheStats = {
            hits: 0,
            misses: 0,
            evictions: 0,
            expired: 0,
            storageUsed: 0,
            totalItems: 0,
            lastCleanup: Date.now(),
            priorityLoaded: {
                high: 0,
                medium: 0,
                low: 0
            }
        };
        
        // LRU tracking
        this.accessOrder = new Map(); // word -> timestamp
        this.cacheKeys = new Set();   // Track all cache keys for cleanup
        
        this.baseUrls = {
            images: 'https://ozrjfegmexvxmuvhvfct.supabase.co/storage/v1/object/public/word-images/',
            audio: 'https://ozrjfegmexvxmuvhvfct.supabase.co/storage/v1/object/public/word-audio/'
        };
        
        // Fallback API configuration - Now using real API keys
        this.fallbackConfig = {
            pixabay: {
                enabled: API_CONFIG.ENABLE_PIXABAY_FALLBACK, // Now enabled with real key
                baseUrl: 'https://pixabay.com/api/',
                apiKey: API_KEYS.PIXABAY_API_KEY,
                params: {
                    ...API_CONFIG.PIXABAY_SETTINGS,
                    min_width: 200,
                    min_height: 200
                }
            },
            elevenlabs: {
                enabled: API_CONFIG.ENABLE_ELEVENLABS_FALLBACK, // Now enabled with real key
                baseUrl: 'https://api.elevenlabs.io/v1',
                apiKey: API_KEYS.ELEVENLABS_API_KEY,
                voiceId: API_CONFIG.ELEVENLABS_SETTINGS.voice_id,
                params: {
                    model_id: API_CONFIG.ELEVENLABS_SETTINGS.model_id,
                    voice_settings: API_CONFIG.ELEVENLABS_SETTINGS.voice_settings
                }
            },
            retry: {
                maxRetries: 3,
                baseDelay: 1000, // 1 second
                maxDelay: 8000   // 8 seconds max
            }
        };
        
        // Fallback usage tracking
        this.fallbackStats = {
            pixabay_requests: 0,
            pixabay_successes: 0,
            elevenlabs_requests: 0,
            elevenlabs_successes: 0,
            placeholder_fallbacks: 0,
            total_fallback_requests: 0
        };
    }

    /**
     * Initialize the service by loading all data
     * @returns {Promise<boolean>} Success status
     */
    async initialize() {
        try {
            // Initialize cache system first
            await this.initializeCache();

            // Load core data
            await Promise.all([
                this.loadWordData(),
                this.loadPhonicsData()
            ]);

            // OPTIMIZATION: Remove aggressive preloading
            // Progressive loading disabled - assets will be loaded on-demand when lessons are published
            // This eliminates ~2000 HTTP requests on startup for unused words

            this.isInitialized = true;
            console.log('AssetService initialized successfully (assets loaded on-demand)');
            return true;
        } catch (error) {
            console.error('Failed to initialize AssetService:', error);
            this.isInitialized = false;
            return false;
        }
    }

    /**
     * Load all 987 words from consolidated_words.json
     * @returns {Promise<Object>} Word data object
     */
    async loadWordData() {
        try {
            const response = await fetch('../assets/consolidated_words.json');
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            
            // Validate data structure
            if (!data.words || !data.metadata) {
                throw new Error('Invalid word data structure: missing words or metadata');
            }
            
            // Validate expected word count
            const wordCount = Object.keys(data.words).length;
            if (wordCount !== 987) {
                console.warn(`Expected 987 words, found ${wordCount}`);
            }
            
            this.wordData = data.words;
            this.metadata = data.metadata;
            
            console.log(`Loaded ${wordCount} words from database`);
            return this.wordData;
            
        } catch (error) {
            console.error('Error loading word data:', error);
            throw new Error(`Failed to load word data: ${error.message}`);
        }
    }

    /**
     * Load and parse phonics chunks from Complete List MD file
     * @returns {Promise<Object>} Processed phonics data
     */
    async loadPhonicsData() {
        try {
            const response = await fetch('../assets/Complete List of Phonics Chunks.md');
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const markdownText = await response.text();
            this.phonicsData = this._parsePhonicsMarkdown(markdownText);
            
            console.log('Loaded phonics data successfully');
            return this.phonicsData;
            
        } catch (error) {
            console.error('Error loading phonics data:', error);
            throw new Error(`Failed to load phonics data: ${error.message}`);
        }
    }

    /**
     * Parse phonics markdown content into structured data
     * @param {string} markdown - Raw markdown content
     * @returns {Object} Structured phonics data
     * @private
     */
    _parsePhonicsMarkdown(markdown) {
        const phonicsData = {
            wordFamilies: [],
            digraphs: [],
            blends: {
                sBlends: [],
                rBlends: [],
                lBlends: [],
                extraSBlends: [],
                extraBlends: [],
                tripleBlends: [],
                endingBlends: []
            },
            vowelTeams: [],
            rControlled: [],
            flossRule: [],
            magicE: [],
            softCG: [],
            yAsVowel: [],
            miscellaneous: []
        };

        const lines = markdown.split('\n');
        let currentSection = null;
        let currentSubsection = null;

        for (const line of lines) {
            const trimmedLine = line.trim();
            
            if (trimmedLine.startsWith('## ')) {
                currentSection = trimmedLine.replace('## ', '').toLowerCase();
                currentSubsection = null;
            } else if (trimmedLine.startsWith('### ')) {
                currentSubsection = trimmedLine.replace('### ', '').toLowerCase();
            } else if (trimmedLine.startsWith('- ')) {
                const chunks = trimmedLine.replace('- ', '').split(', ');
                
                switch (currentSection) {
                    case 'word families (rimes)':
                        phonicsData.wordFamilies.push(...chunks);
                        break;
                    case 'digraphs':
                        phonicsData.digraphs.push(...chunks);
                        break;
                    case 'blends':
                        this._categorizeBlends(chunks, currentSubsection, phonicsData.blends);
                        break;
                    case 'vowel teams & diphthongs':
                        phonicsData.vowelTeams.push(...chunks);
                        break;
                    case 'r-controlled vowels':
                        phonicsData.rControlled.push(...chunks);
                        break;
                    case 'floss rule (doubled endings)':
                        phonicsData.flossRule.push(...chunks);
                        break;
                    case 'magic e (silent e/split digraphs)':
                        phonicsData.magicE.push(...chunks);
                        break;
                    case 'soft \'c\' and \'g\' patterns':
                        phonicsData.softCG.push(...chunks);
                        break;
                    case 'y as a vowel':
                        phonicsData.yAsVowel.push(...chunks);
                        break;
                    case 'miscellaneous patterns':
                        phonicsData.miscellaneous.push(...chunks);
                        break;
                }
            }
        }

        return phonicsData;
    }

    /**
     * Categorize blends into appropriate subsections
     * @param {Array} chunks - Phonics chunks to categorize
     * @param {string} subsection - Current subsection name
     * @param {Object} blends - Blends object to populate
     * @private
     */
    _categorizeBlends(chunks, subsection, blends) {
        if (!subsection) return;
        
        switch (subsection) {
            case 's-blends':
                blends.sBlends.push(...chunks);
                break;
            case 'r-blends':
                blends.rBlends.push(...chunks);
                break;
            case 'l-blends':
                blends.lBlends.push(...chunks);
                break;
            case 'extra s-blends':
                blends.extraSBlends.push(...chunks);
                break;
            case 'extra blends':
                blends.extraBlends.push(...chunks);
                break;
            case 'triple blends':
                blends.tripleBlends.push(...chunks);
                break;
            case 'ending blends':
                blends.endingBlends.push(...chunks);
                break;
        }
    }

    /**
     * Get word with all associated assets and metadata
     * @param {string} word - Word to look up
     * @returns {Object|null} Complete word object with assets or null if not found
     */
    getWordWithAssets(word) {
        if (!this.isInitialized) {
            throw new Error('AssetService not initialized. Call initialize() first.');
        }

        if (!word || typeof word !== 'string') {
            throw new Error('Word parameter must be a non-empty string');
        }

        const trimmedWord = word.trim();
        const normalizedWord = trimmedWord.toLowerCase();
        
        // Try to get cached metadata first
        let wordData = this.getCachedData(normalizedWord, 'metadata');
        
        if (!wordData) {
            // Check for exact match first (preserve original case from JSON)
            wordData = this.wordData[trimmedWord] || this.wordData[normalizedWord];
            
            // If no exact match, try case-insensitive search
            if (!wordData) {
                const foundKey = Object.keys(this.wordData).find(key => 
                    key.toLowerCase() === normalizedWord
                );
                if (foundKey) {
                    wordData = this.wordData[foundKey];
                }
            }

            if (!wordData) {
                console.warn(`Word '${word}' not found in database`);
                return null;
            }
            
            // Cache the word data for future use (async, don't wait)
            if (this.cache.enabled) {
                setTimeout(() => this.cacheWordAssets(normalizedWord, wordData), 0);
            }
        }

        // Update access time for LRU
        this.updateAccessTime(normalizedWord);

        // Try to get cached phonics analysis
        let phonicsChunks = this.getCachedData(normalizedWord, 'phonics');
        if (!phonicsChunks) {
            phonicsChunks = this.getPhonicsChunks(word);
        }

        // Return complete word object with additional computed properties
        return {
            word: word,
            category: wordData.category,
            image_url: wordData.image_url,
            audio_url: wordData.audio_url,
            priority: wordData.priority,
            frequency_score: wordData.frequency_score,
            has_image: wordData.has_image,
            has_audio: wordData.has_audio,
            // Add computed properties
            phonics_chunks: phonicsChunks,
            asset_fallbacks: this.generateFallbackUrls(word, wordData.category),
            // Add async fallback methods for guaranteed asset retrieval
            getImageWithFallback: () => this.getAssetWithFallbackCached(word, 'image'),
            getAudioWithFallback: () => this.getAssetWithFallbackCached(word, 'audio'),
            // Add cache information
            cached: {
                metadata: this.getCachedData(normalizedWord, 'metadata') !== null,
                phonics: this.getCachedData(normalizedWord, 'phonics') !== null,
                image: this.getCachedData(normalizedWord, 'image') !== null,
                audio: this.getCachedData(normalizedWord, 'audio') !== null
            }
        };
    }

    /**
     * Analyze word for phonics chunks and patterns
     * @param {string} word - Word to analyze
     * @returns {Object} Phonics analysis results
     */
    getPhonicsChunks(word) {
        if (!this.isInitialized) {
            throw new Error('AssetService not initialized. Call initialize() first.');
        }

        if (!word || typeof word !== 'string') {
            throw new Error('Word parameter must be a non-empty string');
        }

        const trimmedWord = word.trim();
        const normalizedWord = trimmedWord.toLowerCase();
        
        // Check cache first
        const cached = this.getCachedData(normalizedWord, 'phonics');
        if (cached) {
            return cached;
        }
        const analysis = {
            word: normalizedWord,
            chunks_found: [],
            patterns: {
                word_families: [],
                digraphs: [],
                blends: [],
                vowel_teams: [],
                r_controlled: [],
                magic_e: false,
                soft_cg: [],
                y_as_vowel: [],
                floss_rule: []
            }
        };

        // Analyze word families (rimes)
        this.phonicsData.wordFamilies.forEach(family => {
            if (normalizedWord.endsWith(family)) {
                analysis.patterns.word_families.push(family);
                analysis.chunks_found.push({ type: 'word_family', chunk: family });
            }
        });

        // Analyze digraphs
        this.phonicsData.digraphs.forEach(digraph => {
            if (normalizedWord.includes(digraph)) {
                analysis.patterns.digraphs.push(digraph);
                analysis.chunks_found.push({ type: 'digraph', chunk: digraph });
            }
        });

        // Analyze all types of blends
        const allBlends = [
            ...this.phonicsData.blends.sBlends,
            ...this.phonicsData.blends.rBlends,
            ...this.phonicsData.blends.lBlends,
            ...this.phonicsData.blends.extraSBlends,
            ...this.phonicsData.blends.extraBlends,
            ...this.phonicsData.blends.tripleBlends,
            ...this.phonicsData.blends.endingBlends
        ];

        allBlends.forEach(blend => {
            if (normalizedWord.includes(blend)) {
                analysis.patterns.blends.push(blend);
                analysis.chunks_found.push({ type: 'blend', chunk: blend });
            }
        });

        // Analyze vowel teams
        this.phonicsData.vowelTeams.forEach(team => {
            if (normalizedWord.includes(team)) {
                analysis.patterns.vowel_teams.push(team);
                analysis.chunks_found.push({ type: 'vowel_team', chunk: team });
            }
        });

        // Analyze R-controlled vowels
        this.phonicsData.rControlled.forEach(pattern => {
            if (normalizedWord.includes(pattern)) {
                analysis.patterns.r_controlled.push(pattern);
                analysis.chunks_found.push({ type: 'r_controlled', chunk: pattern });
            }
        });

        // Check for Magic E pattern
        this.phonicsData.magicE.forEach(pattern => {
            const magicPattern = pattern.replace('_', '.');
            const regex = new RegExp(magicPattern);
            if (regex.test(normalizedWord)) {
                analysis.patterns.magic_e = true;
                analysis.chunks_found.push({ type: 'magic_e', chunk: pattern });
            }
        });

        // Analyze soft C/G patterns
        this.phonicsData.softCG.forEach(pattern => {
            if (normalizedWord.includes(pattern)) {
                analysis.patterns.soft_cg.push(pattern);
                analysis.chunks_found.push({ type: 'soft_cg', chunk: pattern });
            }
        });

        // Check for Y as vowel
        if (normalizedWord.includes('y')) {
            analysis.patterns.y_as_vowel.push('y');
            analysis.chunks_found.push({ type: 'y_as_vowel', chunk: 'y' });
        }

        // Check for Floss rule
        this.phonicsData.flossRule.forEach(ending => {
            if (normalizedWord.endsWith(ending)) {
                analysis.patterns.floss_rule.push(ending);
                analysis.chunks_found.push({ type: 'floss_rule', chunk: ending });
            }
        });

        // Cache the analysis result for future use (async, don't wait)
        if (this.cache.enabled) {
            const cacheKey = `${this.cache.keyPrefix}phonics_${normalizedWord}`;
            const cacheItem = {
                timestamp: Date.now(),
                version: this.cache.version,
                data: analysis
            };
            
            setTimeout(() => {
                try {
                    localStorage.setItem(cacheKey, JSON.stringify(cacheItem));
                    this.cacheKeys.add(cacheKey);
                } catch (error) {
                    if (error.name === 'QuotaExceededError') {
                        this.handleStorageQuotaExceeded();
                    }
                }
            }, 0);
        }
        
        return analysis;
    }

    /**
     * Get environment variable with fallback
     * @param {string} key - Environment variable key
     * @param {string} defaultValue - Default value if not found
     * @returns {string} Environment variable value
     * @private
     */
    _getEnvVar(key, defaultValue) {
        // In browser environment, check for window.TwibbleConfig or use defaults
        if (typeof window !== 'undefined' && window.TwibbleConfig && window.TwibbleConfig[key]) {
            return window.TwibbleConfig[key];
        }
        
        // For Node.js environments
        if (typeof process !== 'undefined' && process.env && process.env[key]) {
            return process.env[key];
        }
        
        return defaultValue;
    }

    /**
     * Retry utility with exponential backoff
     * @param {Function} apiCall - Async function to retry
     * @param {number} maxRetries - Maximum number of retry attempts
     * @returns {Promise} Result of successful API call
     */
    async retryWithBackoff(apiCall, maxRetries = null) {
        const retries = maxRetries || this.fallbackConfig.retry.maxRetries;
        let lastError;
        
        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                const result = await apiCall();
                if (attempt > 0) {
                    console.log(`API call succeeded on attempt ${attempt + 1}`);
                }
                return result;
            } catch (error) {
                lastError = error;
                
                if (attempt === retries) {
                    console.error(`API call failed after ${retries + 1} attempts:`, error);
                    throw error;
                }
                
                // Calculate exponential backoff delay
                const delay = Math.min(
                    this.fallbackConfig.retry.baseDelay * Math.pow(2, attempt),
                    this.fallbackConfig.retry.maxDelay
                );
                
                console.warn(`API call attempt ${attempt + 1} failed, retrying in ${delay}ms:`, error.message);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
        
        throw lastError;
    }

    // ============================
    // ASSET URL UTILITY FUNCTIONS
    // ============================

    /**
     * Build optimized search query for image APIs
     * @param {string} word - Word to search for
     * @param {string} category - Word category for context
     * @returns {string} Optimized search query
     */
    buildImageSearchQuery(word, category) {
        const categoryContexts = {
            concrete_nouns: '',           // Use word as-is for concrete nouns
            abstract_terms: 'concept',    // Add context for abstract terms
            action_verbs: 'person',       // Show person doing the action
            adjectives: 'example'         // Show example of the adjective
        };
        
        const context = categoryContexts[category] || '';
        return context ? `${word} ${context}` : word;
    }

    /**
     * Build appropriate text for TTS APIs
     * @param {string} word - Word to generate audio for
     * @param {string} category - Word category
     * @returns {string} Text for TTS generation
     */
    buildAudioText(word, category) {
        // Simple pronunciation with slight pause for clarity
        return `${word.toLowerCase()}.`;
    }

    /**
     * Get placeholder asset URL
     * @param {string} assetType - 'image' or 'audio'
     * @returns {string} Placeholder asset URL
     */
    getPlaceholderAsset(assetType) {
        const placeholders = {
            image: '../assets/placeholders/word-placeholder.webp',
            audio: '../assets/placeholders/word-audio-placeholder.mp3'
        };
        
        return placeholders[assetType] || placeholders.image;
    }

    /**
     * Generate fallback URLs for assets
     * @param {string} word - Word for fallback
     * @param {string} category - Word category
     * @returns {Object} Fallback URLs
     */
    generateFallbackUrls(word, category) {
        return {
            image_fallback: `../assets/fallbacks/${category}/${word}.webp`,
            audio_fallback: `../assets/fallbacks/${category}/${word}.mp3`,
            placeholder_image: '../assets/placeholders/word-placeholder.webp',
            placeholder_audio: '../assets/placeholders/word-audio-placeholder.mp3'
        };
    }

    /**
     * Get fallback image from Pixabay API
     * @param {string} word - Word to get image for
     * @param {string} category - Word category
     * @returns {Promise<string|null>} Image URL or null if failed
     */
    async getFallbackImage(word, category) {
        this.fallbackStats.total_fallback_requests++;
        
        if (!this.fallbackConfig.pixabay.enabled) {
            console.log(`[INFO] Pixabay API disabled, falling back to placeholder for word: ${word}`);
            return `../assets/placeholders/placeholder-${category}.webp`;
        }
        
        try {
            this.fallbackStats.pixabay_requests++;
            
            const searchQuery = this.buildImageSearchQuery(word, category);
            const apiCall = async () => {
                const params = new URLSearchParams({
                    key: this.fallbackConfig.pixabay.apiKey,
                    q: searchQuery,
                    ...this.fallbackConfig.pixabay.params
                });
                
                const response = await fetch(`${this.fallbackConfig.pixabay.baseUrl}?${params}`);
                
                if (!response.ok) {
                    if (response.status === 429) {
                        throw new Error('Pixabay API rate limit exceeded');
                    }
                    throw new Error(`Pixabay API error: ${response.status} ${response.statusText}`);
                }
                
                const data = await response.json();
                
                if (!data.hits || data.hits.length === 0) {
                    throw new Error(`No images found for: ${searchQuery}`);
                }
                
                // Return the highest quality image available
                const image = data.hits[0];
                return image.largeImageURL || image.webformatURL || image.previewURL;
            };
            
            const imageUrl = await this.retryWithBackoff(apiCall);
            this.fallbackStats.pixabay_successes++;
            
            console.log(`Successfully retrieved fallback image for '${word}' from Pixabay`);
            return imageUrl;
            
        } catch (error) {
            console.error(`Pixabay fallback failed for '${word}':`, error.message);
            return null;
        }
    }

    /**
     * Get fallback audio from ElevenLabs API
     * @param {string} word - Word to get audio for
     * @param {string} category - Word category
     * @returns {Promise<string|null>} Audio URL or null if failed
     */
    async getFallbackAudio(word, category) {
        this.fallbackStats.total_fallback_requests++;
        
        if (!this.fallbackConfig.elevenlabs.enabled) {
            console.log(`[INFO] ElevenLabs API disabled, falling back to placeholder for word: ${word}`);
            return `../assets/placeholders/placeholder-audio.mp3`;
        }
        
        try {
            this.fallbackStats.elevenlabs_requests++;
            
            const text = this.buildAudioText(word, category);
            const apiCall = async () => {
                const response = await fetch(
                    `${this.fallbackConfig.elevenlabs.baseUrl}/text-to-speech/${this.fallbackConfig.elevenlabs.voiceId}`,
                    {
                        method: 'POST',
                        headers: {
                            'Accept': 'audio/mpeg',
                            'Content-Type': 'application/json',
                            'xi-api-key': this.fallbackConfig.elevenlabs.apiKey
                        },
                        body: JSON.stringify({
                            text: text,
                            model_id: 'eleven_monolingual_v1',
                            ...this.fallbackConfig.elevenlabs.params
                        })
                    }
                );
                
                if (!response.ok) {
                    if (response.status === 429) {
                        throw new Error('ElevenLabs API rate limit exceeded');
                    }
                    throw new Error(`ElevenLabs API error: ${response.status} ${response.statusText}`);
                }
                
                // Convert response to blob and create object URL
                const audioBlob = await response.blob();
                return URL.createObjectURL(audioBlob);
            };
            
            const audioUrl = await this.retryWithBackoff(apiCall);
            this.fallbackStats.elevenlabs_successes++;
            
            console.log(`Successfully generated fallback audio for '${word}' from ElevenLabs`);
            return audioUrl;
            
        } catch (error) {
            console.error(`ElevenLabs fallback failed for '${word}':`, error.message);
            return null;
        }
    }


    /**
     * Get comprehensive asset with fallback system (cache-enabled version)
     * @param {string} word - Word to get assets for
     * @param {string} assetType - 'image' or 'audio'
     * @returns {Promise<string>} Asset URL (guaranteed to return something)
     */
    async getAssetWithFallbackCached(word, assetType) {
        const trimmedWord = word.trim();
        const normalizedWord = trimmedWord.toLowerCase();
        
        // Check cache for validated asset URL first
        const cachedAsset = this.getCachedData(normalizedWord, assetType);
        if (cachedAsset && cachedAsset.validated && cachedAsset.url) {
            return cachedAsset.url;
        }
        
        // Fallback to original method
        const assetUrl = await this.getAssetWithFallback(word, assetType);
        
        // Cache successful asset URL for future use
        if (this.cache.enabled && assetUrl && !assetUrl.includes('placeholder')) {
            setTimeout(() => this.preloadAsset(normalizedWord, assetType, assetUrl), 0);
        }
        
        return assetUrl;
    }
    
    /**
     * Get comprehensive asset with fallback system (original method)
     * @param {string} word - Word to get assets for
     * @param {string} assetType - 'image' or 'audio'
     * @returns {Promise<string>} Asset URL (guaranteed to return something)
     */
    async getAssetWithFallback(word, assetType) {
        const wordData = this.getWordWithAssets(word);
        if (!wordData) {
            this.fallbackStats.placeholder_fallbacks++;
            return this.getPlaceholderAsset(assetType);
        }
        
        const primaryUrl = assetType === 'image' ? wordData.image_url : wordData.audio_url;
        const hasAsset = assetType === 'image' ? wordData.has_image : wordData.has_audio;
        
        // If primary asset exists and is available, return it
        if (hasAsset && primaryUrl) {
            try {
                // Test if the primary asset is accessible
                const response = await fetch(primaryUrl, { method: 'HEAD' });
                if (response.ok) {
                    return primaryUrl;
                }
            } catch (error) {
                console.warn(`Primary ${assetType} asset not accessible for '${word}':`, error.message);
            }
        }
        
        // Try fallback APIs
        console.log(`Attempting ${assetType} fallback for word: ${word}`);
        
        let fallbackUrl = null;
        if (assetType === 'image') {
            fallbackUrl = await this.getFallbackImage(word, wordData.category);
        } else if (assetType === 'audio') {
            fallbackUrl = await this.getFallbackAudio(word, wordData.category);
        }
        
        if (fallbackUrl) {
            console.log(`Successfully retrieved ${assetType} fallback for '${word}'`);
            return fallbackUrl;
        }
        
        // Final fallback to placeholder
        console.warn(`All ${assetType} fallbacks failed for '${word}', using placeholder`);
        this.fallbackStats.placeholder_fallbacks++;
        return this.getPlaceholderAsset(assetType);
    }


    /**
     * Get words by category
     * @param {string} category - Category to filter by
     * @returns {Array} Array of words in the category
     */
    getWordsByCategory(category) {
        if (!this.isInitialized) {
            throw new Error('AssetService not initialized. Call initialize() first.');
        }

        const validCategories = ['concrete_nouns', 'abstract_terms', 'action_verbs', 'adjectives'];
        if (!validCategories.includes(category)) {
            throw new Error(`Invalid category. Must be one of: ${validCategories.join(', ')}`);
        }

        return Object.entries(this.wordData)
            .filter(([_, wordData]) => wordData.category === category)
            .map(([word, wordData]) => ({ word, ...wordData }));
    }

    /**
     * Get words by priority level
     * @param {string} priority - Priority level ('high', 'medium', 'low')
     * @returns {Array} Array of words with the specified priority
     */
    getWordsByPriority(priority) {
        if (!this.isInitialized) {
            throw new Error('AssetService not initialized. Call initialize() first.');
        }

        const validPriorities = ['high', 'medium', 'low'];
        if (!validPriorities.includes(priority)) {
            throw new Error(`Invalid priority. Must be one of: ${validPriorities.join(', ')}`);
        }

        return Object.entries(this.wordData)
            .filter(([_, wordData]) => wordData.priority === priority)
            .map(([word, wordData]) => ({ word, ...wordData }));
    }

    /**
     * Get fallback system statistics
     * @returns {Object} Fallback usage statistics and health metrics
     */
    getFallbackStats() {
        const stats = { ...this.fallbackStats };
        
        // Calculate success rates
        stats.pixabay_success_rate = stats.pixabay_requests > 0 
            ? (stats.pixabay_successes / stats.pixabay_requests * 100).toFixed(2) + '%'
            : 'N/A';
            
        stats.elevenlabs_success_rate = stats.elevenlabs_requests > 0 
            ? (stats.elevenlabs_successes / stats.elevenlabs_requests * 100).toFixed(2) + '%'
            : 'N/A';
        
        // Overall fallback health
        const totalApiRequests = stats.pixabay_requests + stats.elevenlabs_requests;
        const totalApiSuccesses = stats.pixabay_successes + stats.elevenlabs_successes;
        
        stats.overall_api_success_rate = totalApiRequests > 0
            ? (totalApiSuccesses / totalApiRequests * 100).toFixed(2) + '%'
            : 'N/A';
            
        stats.fallback_health = this._assessFallbackHealth(stats);
        
        return stats;
    }

    /**
     * Assess overall fallback system health
     * @param {Object} stats - Current statistics
     * @returns {string} Health assessment
     * @private
     */
    _assessFallbackHealth(stats) {
        const totalRequests = stats.total_fallback_requests;
        const placeholderRate = totalRequests > 0 ? (stats.placeholder_fallbacks / totalRequests) : 0;
        
        if (totalRequests === 0) return 'Healthy (No fallbacks needed)';
        if (placeholderRate < 0.1) return 'Excellent (90%+ API success)';
        if (placeholderRate < 0.3) return 'Good (70%+ API success)';
        if (placeholderRate < 0.5) return 'Fair (50%+ API success)';
        return 'Poor (High placeholder usage)';
    }

    /**
     * Reset fallback statistics
     */
    resetFallbackStats() {
        this.fallbackStats = {
            pixabay_requests: 0,
            pixabay_successes: 0,
            elevenlabs_requests: 0,
            elevenlabs_successes: 0,
            placeholder_fallbacks: 0,
            total_fallback_requests: 0
        };
        console.log('Fallback statistics reset');
    }

    /**
     * Enable/disable fallback APIs (for production deployment)
     * @param {Object} config - Configuration object
     * @param {boolean} config.pixabay - Enable Pixabay API
     * @param {boolean} config.elevenlabs - Enable ElevenLabs API
     */
    configureFallbackApis(config) {
        if (config.pixabay !== undefined) {
            this.fallbackConfig.pixabay.enabled = config.pixabay;
            console.log(`Pixabay API ${config.pixabay ? 'enabled' : 'disabled'}`);
        }
        
        if (config.elevenlabs !== undefined) {
            this.fallbackConfig.elevenlabs.enabled = config.elevenlabs;
            console.log(`ElevenLabs API ${config.elevenlabs ? 'enabled' : 'disabled'}`);
        }
    }

    /**
     * Initialize cache system and clean expired items
     * @returns {Promise<void>}
     */
    async initializeCache() {
        try {
            // Clear expired cache items
            await this.clearExpiredCache();
            
            // Calculate current storage usage
            this.updateCacheStats();
            
            // Ensure we have room for new cache items
            await this.ensureStorageSpace();
            
            console.log('Cache system initialized successfully');
        } catch (error) {
            console.error('Cache initialization failed:', error);
            // Continue without cache if initialization fails
            this.cache.enabled = false;
        }
    }
    
    /**
     * Clear expired cache items based on 30-day expiration
     * @returns {Promise<void>}
     */
    async clearExpiredCache() {
        const now = Date.now();
        const expiredKeys = [];
        
        // Check all localStorage keys for expired cache items
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || !key.startsWith(this.cache.keyPrefix)) continue;
            
            try {
                const item = JSON.parse(localStorage.getItem(key));
                if (item && item.timestamp) {
                    const age = now - item.timestamp;
                    if (age > this.cache.maxAge) {
                        expiredKeys.push(key);
                    }
                }
            } catch (error) {
                // Invalid cache item, mark for removal
                expiredKeys.push(key);
            }
        }
        
        // Remove expired items
        expiredKeys.forEach(key => {
            localStorage.removeItem(key);
            this.cacheKeys.delete(key);
            const word = this.extractWordFromCacheKey(key);
            if (word) {
                this.accessOrder.delete(word);
            }
        });
        
        this.cacheStats.expired += expiredKeys.length;
        if (expiredKeys.length > 0) {
            console.log(`Cleared ${expiredKeys.length} expired cache items`);
        }
    }
    
    /**
     * Update cache statistics by scanning localStorage
     */
    updateCacheStats() {
        let totalSize = 0;
        let totalItems = 0;
        
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key) continue;
            
            const value = localStorage.getItem(key);
            if (value) {
                totalSize += (key.length + value.length) * 2; // UTF-16 encoding
                if (key.startsWith(this.cache.keyPrefix)) {
                    totalItems++;
                    this.cacheKeys.add(key);
                }
            }
        }
        
        this.cacheStats.storageUsed = totalSize;
        this.cacheStats.totalItems = totalItems;
    }
    
    /**
     * Ensure there's enough storage space, evicting LRU items if needed
     * @returns {Promise<void>}
     */
    async ensureStorageSpace() {
        // Estimate localStorage quota (typically 5-10MB)
        const quotaEstimate = 5 * 1024 * 1024; // 5MB conservative estimate
        const maxUsage = quotaEstimate * this.cache.maxStorageUsage;
        
        if (this.cacheStats.storageUsed > maxUsage) {
            console.log('Storage usage high, starting LRU eviction');
            await this.evictLRUItems(Math.floor(this.cacheStats.totalItems * 0.2)); // Evict 20%
        }
    }
    
    /**
     * Evict least recently used items from cache
     * @param {number} count - Number of items to evict
     * @returns {Promise<void>}
     */
    async evictLRUItems(count) {
        // Sort by access time (oldest first)
        const sortedEntries = Array.from(this.accessOrder.entries())
            .sort(([, a], [, b]) => a - b);
        
        const itemsToEvict = sortedEntries.slice(0, count);
        
        for (const [word, ] of itemsToEvict) {
            await this.evictWordFromCache(word);
        }
        
        this.cacheStats.evictions += itemsToEvict.length;
        console.log(`Evicted ${itemsToEvict.length} LRU cache items`);
    }
    
    /**
     * Evict all cache entries for a specific word
     * @param {string} word - Word to evict
     */
    async evictWordFromCache(word) {
        const keysToRemove = Array.from(this.cacheKeys).filter(key => 
            key.includes(`_${word}_`) || key.endsWith(`_${word}`)
        );
        
        keysToRemove.forEach(key => {
            localStorage.removeItem(key);
            this.cacheKeys.delete(key);
        });
        
        this.accessOrder.delete(word);
    }
    
    /**
     * Extract word from cache key
     * @param {string} key - Cache key
     * @returns {string|null} Extracted word
     */
    extractWordFromCacheKey(key) {
        const match = key.match(/_([^_]+)_?(?:image|audio|phonics|metadata)?$/);
        return match ? match[1] : null;
    }
    
    /**
     * Start progressive loading of high-priority words
     */
    startProgressiveLoading() {
        // Don't block initialization - run progressively in background
        setTimeout(() => this.preloadHighPriorityWords(), 100);
        setTimeout(() => this.backgroundLoadWords('medium'), 5000);
        setTimeout(() => this.backgroundLoadWords('low'), 15000);
    }
    
    /**
     * Preload high-priority words (frequency_score >= 8)
     * @returns {Promise<void>}
     */
    async preloadHighPriorityWords() {
        if (!this.wordData || !this.cache.enabled) return;
        
        const highPriorityWords = Object.entries(this.wordData)
            .filter(([, wordData]) => wordData.frequency_score >= this.cache.priorityThresholds.high)
            .sort(([, a], [, b]) => b.frequency_score - a.frequency_score)
            .slice(0, 100); // Limit to top 100 high-priority words
        
        console.log(`Starting preload of ${highPriorityWords.length} high-priority words`);
        
        for (const [word, wordData] of highPriorityWords) {
            try {
                await this.cacheWordAssets(word, wordData);
                this.cacheStats.priorityLoaded.high++;
                
                // Small delay to avoid blocking UI
                await new Promise(resolve => setTimeout(resolve, 10));
            } catch (error) {
                console.warn(`Failed to preload high-priority word '${word}':`, error.message);
            }
        }
        
        console.log(`Preloaded ${this.cacheStats.priorityLoaded.high} high-priority words`);
    }
    
    /**
     * Background loading for medium and low priority words
     * @param {string} priority - 'medium' or 'low'
     * @returns {Promise<void>}
     */
    async backgroundLoadWords(priority) {
        if (!this.wordData || !this.cache.enabled) return;
        
        const threshold = this.cache.priorityThresholds[priority];
        const upperThreshold = priority === 'medium' ? this.cache.priorityThresholds.high : this.cache.priorityThresholds.medium;
        
        const wordsToLoad = Object.entries(this.wordData)
            .filter(([, wordData]) => {
                const score = wordData.frequency_score;
                return priority === 'medium' 
                    ? score >= threshold && score < upperThreshold
                    : score >= threshold && score < this.cache.priorityThresholds.medium;
            })
            .sort(([, a], [, b]) => b.frequency_score - a.frequency_score);
        
        console.log(`Starting background load of ${wordsToLoad.length} ${priority}-priority words`);
        
        for (const [word, wordData] of wordsToLoad) {
            try {
                await this.cacheWordAssets(word, wordData);
                this.cacheStats.priorityLoaded[priority]++;
                
                // Longer delay for background loading to avoid performance impact
                await new Promise(resolve => setTimeout(resolve, 50));
            } catch (error) {
                console.warn(`Failed to background load ${priority}-priority word '${word}':`, error.message);
            }
        }
        
        console.log(`Background loaded ${this.cacheStats.priorityLoaded[priority]} ${priority}-priority words`);
    }
    
    /**
     * Cache word assets (images, audio, phonics analysis)
     * @param {string} word - Word to cache
     * @param {Object} wordData - Word data object
     * @returns {Promise<void>}
     */
    async cacheWordAssets(word, wordData) {
        const now = Date.now();
        this.updateAccessTime(word);
        
        // Cache word metadata
        const metadataKey = `${this.cache.keyPrefix}metadata_${word}`;
        const metadataItem = {
            timestamp: now,
            version: this.cache.version,
            data: wordData
        };
        
        try {
            localStorage.setItem(metadataKey, JSON.stringify(metadataItem));
            this.cacheKeys.add(metadataKey);
        } catch (error) {
            if (error.name === 'QuotaExceededError') {
                await this.handleStorageQuotaExceeded();
                return; // Skip this item
            }
            throw error;
        }
        
        // Cache phonics analysis
        try {
            const phonicsAnalysis = this.getPhonicsChunks(word);
            const phonicsKey = `${this.cache.keyPrefix}phonics_${word}`;
            const phonicsItem = {
                timestamp: now,
                version: this.cache.version,
                data: phonicsAnalysis
            };
            
            localStorage.setItem(phonicsKey, JSON.stringify(phonicsItem));
            this.cacheKeys.add(phonicsKey);
        } catch (error) {
            if (error.name === 'QuotaExceededError') {
                await this.handleStorageQuotaExceeded();
                return;
            }
        }
        
        // Preload and cache assets if available
        if (wordData.has_image && wordData.image_url) {
            this.preloadAsset(word, 'image', wordData.image_url);
        }
        
        if (wordData.has_audio && wordData.audio_url) {
            this.preloadAsset(word, 'audio', wordData.audio_url);
        }
    }
    
    /**
     * Preload and cache an asset
     * @param {string} word - Word the asset belongs to
     * @param {string} type - 'image' or 'audio'
     * @param {string} url - Asset URL
     */
    async preloadAsset(word, type, url) {
        try {
            const response = await fetch(url, { method: 'HEAD' });
            if (response.ok) {
                const cacheKey = `${this.cache.keyPrefix}${type}_${word}`;
                const cacheItem = {
                    timestamp: Date.now(),
                    version: this.cache.version,
                    url: url,
                    validated: true
                };
                
                localStorage.setItem(cacheKey, JSON.stringify(cacheItem));
                this.cacheKeys.add(cacheKey);
            }
        } catch (error) {
            // Silently fail for preloading - will fallback when needed
        }
    }
    
    /**
     * Handle storage quota exceeded errors
     * @returns {Promise<void>}
     */
    async handleStorageQuotaExceeded() {
        console.warn('localStorage quota exceeded, performing emergency cleanup');
        
        // Evict 30% of cached items
        const itemsToEvict = Math.floor(this.cacheStats.totalItems * 0.3);
        await this.evictLRUItems(itemsToEvict);
        
        // Update stats after cleanup
        this.updateCacheStats();
    }
    
    /**
     * Update access time for LRU tracking
     * @param {string} word - Word being accessed
     */
    updateAccessTime(word) {
        this.accessOrder.set(word, Date.now());
        
        // Limit LRU tracking to prevent memory issues
        if (this.accessOrder.size > this.cache.lruLimit) {
            const oldestEntry = this.accessOrder.entries().next().value;
            if (oldestEntry) {
                this.accessOrder.delete(oldestEntry[0]);
            }
        }
    }
    
    /**
     * Get cached data for a word
     * @param {string} word - Word to get cached data for
     * @param {string} type - Cache type ('metadata', 'phonics', 'image', 'audio')
     * @returns {Object|null} Cached data or null if not found/expired
     */
    getCachedData(word, type) {
        if (!this.cache.enabled) return null;
        
        const key = `${this.cache.keyPrefix}${type}_${word}`;
        
        try {
            const cachedItem = localStorage.getItem(key);
            if (!cachedItem) {
                this.cacheStats.misses++;
                return null;
            }
            
            const parsed = JSON.parse(cachedItem);
            const now = Date.now();
            
            // Check expiration
            if (now - parsed.timestamp > this.cache.maxAge) {
                localStorage.removeItem(key);
                this.cacheKeys.delete(key);
                this.cacheStats.expired++;
                this.cacheStats.misses++;
                return null;
            }
            
            // Update access time and return data
            this.updateAccessTime(word);
            this.cacheStats.hits++;
            return parsed.data;
            
        } catch (error) {
            // Invalid cache item, remove it
            localStorage.removeItem(key);
            this.cacheKeys.delete(key);
            this.cacheStats.misses++;
            return null;
        }
    }
    
    /**
     * Get comprehensive cache statistics
     * @returns {Object} Detailed cache statistics
     */
    getCacheStats() {
        const hitRate = this.cacheStats.hits + this.cacheStats.misses > 0 
            ? ((this.cacheStats.hits / (this.cacheStats.hits + this.cacheStats.misses)) * 100).toFixed(2) + '%'
            : '0%';
            
        const storageUsageMB = (this.cacheStats.storageUsed / (1024 * 1024)).toFixed(2);
        
        return {
            enabled: this.cache.enabled,
            hitRate: hitRate,
            hits: this.cacheStats.hits,
            misses: this.cacheStats.misses,
            evictions: this.cacheStats.evictions,
            expired: this.cacheStats.expired,
            totalItems: this.cacheStats.totalItems,
            storageUsedMB: storageUsageMB,
            accessOrderSize: this.accessOrder.size,
            priorityLoaded: { ...this.cacheStats.priorityLoaded },
            lastCleanup: new Date(this.cacheStats.lastCleanup).toISOString(),
            health: this.getCacheHealth()
        };
    }
    
    /**
     * Assess cache health status
     * @returns {string} Health assessment
     */
    getCacheHealth() {
        if (!this.cache.enabled) return 'Disabled';
        
        const totalRequests = this.cacheStats.hits + this.cacheStats.misses;
        if (totalRequests === 0) return 'Healthy (No requests)';
        
        const hitRate = this.cacheStats.hits / totalRequests;
        const evictionRate = this.cacheStats.evictions / this.cacheStats.totalItems;
        
        if (hitRate >= 0.8 && evictionRate < 0.1) return 'Excellent';
        if (hitRate >= 0.6 && evictionRate < 0.2) return 'Good';
        if (hitRate >= 0.4 && evictionRate < 0.3) return 'Fair';
        return 'Poor';
    }
    
    /**
     * Clear all cache data
     * @returns {Promise<void>}
     */
    async clearAllCache() {
        const keysToRemove = Array.from(this.cacheKeys);
        keysToRemove.forEach(key => localStorage.removeItem(key));
        
        this.cacheKeys.clear();
        this.accessOrder.clear();
        
        // Reset stats
        this.cacheStats = {
            hits: 0,
            misses: 0,
            evictions: 0,
            expired: 0,
            storageUsed: 0,
            totalItems: 0,
            lastCleanup: Date.now(),
            priorityLoaded: { high: 0, medium: 0, low: 0 }
        };
        
        console.log(`Cleared ${keysToRemove.length} cache items`);
    }
    
    /**
     * Load assets for a specific lesson's word list (publish-time loading)
     * @param {Array<string>} wordList - Array of words to preload assets for
     * @param {Object} options - Loading options
     * @returns {Promise<Object>} Loading results with success/failure counts
     */
    async loadAssetsForLesson(wordList, options = {}) {
        if (!this.isInitialized) {
            throw new Error('AssetService not initialized. Call initialize() first.');
        }

        if (!Array.isArray(wordList) || wordList.length === 0) {
            console.warn('AssetService.loadAssetsForLesson: Empty or invalid word list provided');
            return { success: 0, failed: 0, skipped: 0 };
        }

        const {
            concurrent = 5,           // Max concurrent asset loads
            includeImages = true,
            includeAudio = true,
            showProgress = true
        } = options;

        console.log(`🚀 Loading assets for ${wordList.length} lesson words...`);

        const results = {
            success: 0,
            failed: 0,
            skipped: 0,
            loadedWords: [],
            failedWords: []
        };

        // Process words in batches to avoid overwhelming the network
        const batchSize = concurrent;
        for (let i = 0; i < wordList.length; i += batchSize) {
            const batch = wordList.slice(i, i + batchSize);

            const batchPromises = batch.map(async (word) => {
                const normalizedWord = word.toLowerCase().trim();

                try {
                    // Get word data to check if assets are available
                    const wordData = this.getWordWithAssets(normalizedWord);
                    if (!wordData) {
                        console.warn(`Word '${normalizedWord}' not found in database`);
                        results.failed++;
                        results.failedWords.push(normalizedWord);
                        return;
                    }

                    const assetPromises = [];

                    // Load image asset if available and requested
                    if (includeImages && wordData.has_image && wordData.image_url) {
                        assetPromises.push(this.preloadAsset(normalizedWord, 'image', wordData.image_url));
                    }

                    // Load audio asset if available and requested
                    if (includeAudio && wordData.has_audio && wordData.audio_url) {
                        assetPromises.push(this.preloadAsset(normalizedWord, 'audio', wordData.audio_url));
                    }

                    if (assetPromises.length > 0) {
                        await Promise.allSettled(assetPromises);
                        results.success++;
                        results.loadedWords.push(normalizedWord);

                        if (showProgress && (results.success + results.failed + results.skipped) % 10 === 0) {
                            console.log(`📦 Asset loading progress: ${results.success + results.failed + results.skipped}/${wordList.length} words processed`);
                        }
                    } else {
                        results.skipped++;
                    }

                } catch (error) {
                    console.warn(`Failed to load assets for word '${normalizedWord}':`, error.message);
                    results.failed++;
                    results.failedWords.push(normalizedWord);
                }
            });

            // Wait for batch completion before processing next batch
            await Promise.allSettled(batchPromises);

            // Small delay between batches to prevent overwhelming
            if (i + batchSize < wordList.length) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        }

        console.log(`✅ Asset loading complete: ${results.success} successful, ${results.failed} failed, ${results.skipped} skipped`);

        if (results.failedWords.length > 0) {
            console.warn('Words with asset loading failures:', results.failedWords.join(', '));
        }

        return results;
    }

    /**
     * Get service status and statistics
     * @returns {Object} Service status information
     */
    getStatus() {
        return {
            initialized: this.isInitialized,
            word_count: this.wordData ? Object.keys(this.wordData).length : 0,
            phonics_loaded: this.phonicsData !== null,
            metadata: this.metadata,
            categories: this.metadata?.categories || null,
            base_urls: this.baseUrls,
            cache_stats: this.getCacheStats(),
            fallback_config: {
                pixabay_enabled: this.fallbackConfig.pixabay.enabled,
                elevenlabs_enabled: this.fallbackConfig.elevenlabs.enabled,
                max_retries: this.fallbackConfig.retry.maxRetries
            },
            fallback_stats: this.getFallbackStats()
        };
    }

    /**
     * Search words by partial match
     * @param {string} query - Search query
     * @param {number} limit - Maximum results (default: 50)
     * @returns {Array} Array of matching words
     */
    searchWords(query, limit = 50) {
        if (!this.isInitialized) {
            throw new Error('AssetService not initialized. Call initialize() first.');
        }

        if (!query || typeof query !== 'string') {
            return [];
        }

        const normalizedQuery = query.toLowerCase().trim();
        const results = [];

        for (const [word, wordData] of Object.entries(this.wordData)) {
            if (word.toLowerCase().includes(normalizedQuery)) {
                results.push({ word, ...wordData });
                if (results.length >= limit) break;
            }
        }

        return results.sort((a, b) => {
            // Sort by frequency score descending, then alphabetically
            if (a.frequency_score !== b.frequency_score) {
                return b.frequency_score - a.frequency_score;
            }
            return a.word.localeCompare(b.word);
        });
    }
}

// Create singleton instance
const assetService = new AssetService();

// Export the service instance and class
export { AssetService, assetService };
export default assetService;