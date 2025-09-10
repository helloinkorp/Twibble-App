/**
 * Word Chips Component System - PRD Compliant
 * Implements drag-and-drop word chips with activity color coding
 * Colors: Vocabulary=pastel yellow, Spelling=pastel mint, Phonics=pastel purple
 * Multiple activities = gray with colored dots
 */

// ============================
// CONSTANTS
// ============================

// Timeout constants for UI interactions
const UI_TIMEOUTS = {
  HOVER_DELAY: 500,        // Delay before showing hover tooltips (ms)
  TOOLTIP_AUTO_HIDE: 3000  // Auto-hide timeout for tooltips (ms)
};

// Import unified createWordChip implementation
import { createWordChip, updateChipAppearance } from '../utils/word-chip.js';

// Import AssetService for word validation
import assetService from '../js/services/AssetService.js';

/**
 * Creates a chip container (drop zone) for an activity group
 * @param {Object} config - Container configuration
 * @param {string} config.activity - Activity type (vocabulary, spelling, phonics)
 * @param {string} config.title - Container title
 * @param {Function} config.onDrop - Drop callback function
 * @returns {HTMLElement} Container element
 */
function createChipContainer(config = {}) {
  const {
    activity = 'vocabulary',
    title = 'Words',
    onDrop = null
  } = config;

  const container = document.createElement('div');
  container.className = 'chip-container';
  container.setAttribute('data-activity', activity);

  // Setup drop zone functionality
  if (onDrop) {
    container.addEventListener('dragover', handleDragOver);
    container.addEventListener('drop', (e) => handleDrop(e, activity, onDrop));
    container.addEventListener('dragenter', handleDragEnter);
    container.addEventListener('dragleave', handleDragLeave);
  }

  return container;
}

/**
 * Drag and drop event handlers
 */
let draggedChip = null;

function handleDragStart(e) {
  draggedChip = e.target;
  e.target.classList.add('dragging');
  
  // Set drag data
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', e.target.getAttribute('data-word'));
  e.dataTransfer.setData('chip-id', e.target.getAttribute('data-chip-id'));
}

function handleDragEnd(e) {
  e.target.classList.remove('dragging');
  draggedChip = null;
}

function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

function handleDragEnter(e) {
  e.preventDefault();
  if (e.target.classList.contains('chip-container')) {
    e.target.classList.add('drop-zone');
  }
}

function handleDragLeave(e) {
  if (e.target.classList.contains('chip-container')) {
    // Only remove drop-zone if we're actually leaving the container
    const rect = e.target.getBoundingClientRect();
    const x = e.clientX;
    const y = e.clientY;
    
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      e.target.classList.remove('drop-zone');
    }
  }
}

function handleDrop(e, targetActivity, onDropCallback) {
  e.preventDefault();
  const container = e.currentTarget;
  container.classList.remove('drop-zone');
  
  const chipId = e.dataTransfer.getData('chip-id');
  const word = e.dataTransfer.getData('text/plain');
  
  if (draggedChip && onDropCallback) {
    onDropCallback(chipId, word, targetActivity, draggedChip);
  }
}

/**
 * Chip Management System - Handles chip state and operations
 * Enhanced with AssetService integration for word validation and asset preview
 */
class ChipManager {
  constructor() {
    this.chips = new Map(); // chipId -> {word, activities, element}
    this.containers = new Map(); // activity -> container element
    this.changeHandlers = [];
    this.assetServiceInitialized = false;
    
    // Initialize AssetService if not already done
    this.initializeAssetService();
    this.activityStates = new Map(); // groupId -> {vocabulary: boolean, spelling: boolean, phonics: boolean}
    this.initializeActivityTracking();
  }

  // ============================
  // DOM UTILITY FUNCTIONS
  // ============================

  /**
   * Create a Material Symbols icon element
   * @param {string} iconName - Material Symbols icon name
   * @param {string} className - Additional CSS class name
   * @param {string} title - Title/tooltip text
   * @returns {HTMLElement} Icon element
   */
  createMaterialIcon(iconName, className = 'material-symbols-outlined', title = '') {
    const icon = document.createElement('span');
    icon.className = className;
    icon.textContent = iconName;
    if (title) {
      icon.setAttribute('title', title);
    }
    return icon;
  }

  /**
   * Create a div element with class and optional content
   * @param {string} className - CSS class name
   * @param {string} textContent - Optional text content
   * @returns {HTMLElement} Div element
   */
  createDiv(className, textContent = '') {
    const div = document.createElement('div');
    div.className = className;
    if (textContent) {
      div.textContent = textContent;
    }
    return div;
  }

  /**
   * Insert element before target or append to parent
   * @param {HTMLElement} parent - Parent element
   * @param {HTMLElement} newElement - Element to insert
   * @param {HTMLElement} target - Target element to insert before (optional)
   */
  insertElement(parent, newElement, target = null) {
    if (target) {
      parent.insertBefore(newElement, target);
    } else {
      parent.appendChild(newElement);
    }
  }

  /**
   * Remove element if it exists
   * @param {HTMLElement} element - Element to remove
   */
  removeElementSafely(element) {
    if (element && element.parentNode) {
      element.parentNode.removeChild(element);
    }
  }

  // ============================
  // WORD VALIDATION UTILITIES
  // ============================

  /**
   * Check if a word string is valid (non-empty and contains letters)
   * @param {string} word - Word to validate
   * @returns {boolean} True if word is valid
   */
  isValidWordString(word) {
    return word && typeof word === 'string' && word.trim().length > 0;
  }

  /**
   * Normalize word for comparison (lowercase and trimmed)
   * @param {string} word - Word to normalize
   * @returns {string} Normalized word
   */
  normalizeWord(word) {
    return word ? word.toLowerCase().trim() : '';
  }

  /**
   * Calculate simple edit distance for typo detection
   * @param {string} word1 - First word
   * @param {string} word2 - Second word
   * @returns {number} Edit distance
   */
  calculateEditDistance(word1, word2) {
    const matrix = [];
    const len1 = word1.length;
    const len2 = word2.length;

    // Initialize matrix
    for (let i = 0; i <= len1; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= len2; j++) {
      matrix[0][j] = j;
    }

    // Calculate distances
    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        if (word1.charAt(i - 1) === word2.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // substitution
            matrix[i][j - 1] + 1,     // insertion
            matrix[i - 1][j] + 1      // deletion
          );
        }
      }
    }

    return matrix[len1][len2];
  }

  /**
   * Create validation result object with consistent structure
   * @param {boolean} isValid - Whether word is valid
   * @param {string} word - The word being validated
   * @param {Object} options - Additional validation options
   * @returns {Object} Validation result object
   */
  createValidationResult(isValid, word, options = {}) {
    const result = {
      isValid,
      word: this.normalizeWord(word),
      suggestions: options.suggestions || []
    };

    if (options.error) {
      result.error = options.error;
    }

    if (options.warning) {
      result.warning = options.warning;
    }

    if (options.wordData) {
      result.wordData = options.wordData;
      result.hasAssets = {
        image: options.wordData.has_image,
        audio: options.wordData.has_audio
      };
      result.assetUrls = {
        image: options.wordData.image_url,
        audio: options.wordData.audio_url
      };
    }

    return result;
  }

  /**
   * Initialize AssetService for word validation
   */
  async initializeAssetService() {
    if (!assetService.isInitialized) {
      try {
        await assetService.initialize();
        this.assetServiceInitialized = true;
        console.log('ChipManager: AssetService initialized successfully');
      } catch (error) {
        console.warn('ChipManager: AssetService initialization failed:', error);
        this.assetServiceInitialized = false;
      }
    } else {
      this.assetServiceInitialized = true;
    }
  }

  /**
   * Initialize activity state tracking for all word groups
   */
  initializeActivityTracking() {
    // Initialize activity states for Manual Entry groups
    this.activityStates.set('vocabulary', { vocabulary: true, spelling: false, phonics: false });
    this.activityStates.set('spelling', { vocabulary: false, spelling: true, phonics: false });
    this.activityStates.set('phonics', { vocabulary: false, spelling: false, phonics: true });
    
    // Initialize activity states for File Upload groups
    this.activityStates.set('file-vocabulary', { vocabulary: true, spelling: false, phonics: false });
    this.activityStates.set('file-spelling', { vocabulary: false, spelling: true, phonics: false });
    this.activityStates.set('file-phonics', { vocabulary: false, spelling: false, phonics: true });
  }

  /**
   * Add a change handler to be called when chips change
   */
  onChipChange(handler) {
    this.changeHandlers.push(handler);
  }

  /**
   * Trigger change handlers
   */
  triggerChange() {
    this.changeHandlers.forEach(handler => handler(this.getAllChips()));
  }

  /**
   * Add a new chip to the system with AssetService validation
   * @param {string} word - Word to add
   * @param {Array} activities - Activities for the word
   * @param {string} containerId - Container to add the chip to
   * @param {boolean} skipValidation - Skip validation (for batch imports)
   * @returns {string|null} Chip ID or null if failed
   */
  addChip(word, activities = ['vocabulary'], containerId = 'vocabulary', skipValidation = false) {
    // CRITICAL FIX: Validate inputs and ensure activities is never empty
    if (!word || typeof word !== 'string' || word.trim().length === 0) {
      console.error('ChipManager.addChip: Invalid word provided:', word);
      return null;
    }
    
    // Ensure activities is an array and not empty
    if (!Array.isArray(activities) || activities.length === 0) {
      console.warn('ChipManager.addChip: Empty activities array, defaulting to vocabulary');
      activities = ['vocabulary'];
    }

    // Check if container exists
    const container = this.containers.get(containerId);
    if (!container) {
      console.error(`ChipManager.addChip: Container '${containerId}' not registered! Available containers:`, Array.from(this.containers.keys()));
      return null;
    }

    // Validate word against AssetService (unless skipped for batch imports)
    let validationResult = null;
    if (!skipValidation) {
      validationResult = this.validateWord(word);
    }

    const chipConfig = {
      word: word.trim(),
      activities,
      onDelete: (chipId) => this.deleteChip(chipId),
      draggable: true
    };

    const chipElement = createWordChip(chipConfig);
    const chipId = chipElement.getAttribute('data-chip-id');
    
    // Apply validation styling and features
    if (validationResult) {
      this.applyValidationStyling(chipElement, validationResult);
      
      // Add asset preview on hover for valid words
      if (validationResult.isValid && validationResult.wordData) {
        this.addAssetPreviewHover(chipElement, validationResult.wordData);
      }
    }
    
    // Store chip data with validation info
    this.chips.set(chipId, {
      word: word.trim(),
      activities: [...activities],
      element: chipElement,
      containerId,
      validation: validationResult
    });

    // Add to container
    container.appendChild(chipElement);
    container.classList.remove('empty');
    
    // Log result with validation status
    if (validationResult) {
      const status = validationResult.isValid ? 'valid' : 'invalid';
      console.log(`ChipManager.addChip: Added "${word.trim()}" (${status}) to ${containerId} with activities:`, activities);
      
      // Show suggestions for invalid words
      if (!validationResult.isValid && validationResult.suggestions.length > 0) {
        console.info(`Suggestions for "${word.trim()}": ${validationResult.suggestions.join(', ')}`);
      }
    } else {
      console.log(`ChipManager.addChip: Added "${word.trim()}" to ${containerId} with activities (validation skipped):`, activities);
    }

    this.triggerChange();
    return chipId;
  }

  /**
   * Apply validation styling to chip element based on validation result
   * @param {HTMLElement} chipElement - Chip element to style
   * @param {Object} validationResult - Validation result from validateWord
   * @private
   */
  applyValidationStyling(chipElement, validationResult) {
    if (!chipElement || !validationResult) return;

    // Remove existing validation classes
    chipElement.classList.remove('word-valid', 'word-invalid', 'word-warning');
    
    if (validationResult.isValid) {
      chipElement.classList.add('word-valid');
      chipElement.setAttribute('title', `Valid word: ${validationResult.word}`);
      
      // Add asset indicators if available
      if (validationResult.hasAssets) {
        const existingIndicators = chipElement.querySelector('.asset-indicators');
        if (!existingIndicators) {
          const indicators = this.createDiv('asset-indicators');
          
          if (validationResult.hasAssets.image) {
            const imageIcon = this.createMaterialIcon('image', 'material-symbols-outlined asset-icon', 'Image available');
            indicators.appendChild(imageIcon);
          }
          
          if (validationResult.hasAssets.audio) {
            const audioIcon = this.createMaterialIcon('volume_up', 'material-symbols-outlined asset-icon', 'Audio available');
            indicators.appendChild(audioIcon);
          }
          
          // Insert indicators before delete button if it exists
          const deleteBtn = chipElement.querySelector('.delete-btn');
          this.insertElement(chipElement, indicators, deleteBtn);
        }
      }
    } else {
      chipElement.classList.add('word-invalid');
      let title = `Invalid word: ${validationResult.word}`;
      if (validationResult.suggestions && validationResult.suggestions.length > 0) {
        title += `\nSuggestions: ${validationResult.suggestions.join(', ')}`;
      }
      chipElement.setAttribute('title', title);
      
      // Add warning indicator
      const existingWarning = chipElement.querySelector('.validation-warning');
      if (!existingWarning) {
        const warningIcon = this.createMaterialIcon('warning', 'material-symbols-outlined validation-warning', 'Word not found in database');
        
        // Insert warning before delete button if it exists
        const deleteBtn = chipElement.querySelector('.delete-btn');
        this.insertElement(chipElement, warningIcon, deleteBtn);
      }
    }
    
    // Handle warnings (validation failed but word allowed)
    if (validationResult.warning) {
      chipElement.classList.add('word-warning');
    }
  }

  /**
   * Add asset preview hover functionality to chip
   * @param {HTMLElement} chipElement - Chip element
   * @param {Object} wordData - Word data with assets
   * @private
   */
  addAssetPreviewHover(chipElement, wordData) {
    if (!chipElement || !wordData) return;

    let hoverTimeout = null;
    
    const showPreview = () => {
      hoverTimeout = setTimeout(() => {
        this.showAssetPreview(chipElement, wordData);
      }, UI_TIMEOUTS.HOVER_DELAY); // Show after hover delay
    };
    
    const hidePreview = () => {
      if (hoverTimeout) {
        clearTimeout(hoverTimeout);
        hoverTimeout = null;
      }
      this.hideAssetPreview(chipElement);
    };
    
    chipElement.addEventListener('mouseenter', showPreview);
    chipElement.addEventListener('mouseleave', hidePreview);
    chipElement.addEventListener('focus', showPreview);
    chipElement.addEventListener('blur', hidePreview);
  }

  /**
   * Get validation status for a chip
   * @param {string} chipId - Chip ID to check
   * @returns {Object|null} Validation result or null
   */
  getChipValidation(chipId) {
    const chipData = this.chips.get(chipId);
    return chipData ? chipData.validation : null;
  }

  /**
   * Revalidate all chips (useful after AssetService updates)
   */
  revalidateAllChips() {
    if (!this.assetServiceInitialized) {
      console.warn('ChipManager.revalidateAllChips: AssetService not initialized');
      return;
    }

    console.log('ChipManager: Revalidating all chips...');
    let validCount = 0;
    let invalidCount = 0;
    
    for (const [chipId, chipData] of this.chips) {
      const validationResult = this.validateWord(chipData.word);
      chipData.validation = validationResult;
      
      // Update chip styling
      this.applyValidationStyling(chipData.element, validationResult);
      
      // Add/update asset preview for valid words
      if (validationResult.isValid && validationResult.wordData) {
        this.addAssetPreviewHover(chipData.element, validationResult.wordData);
        validCount++;
      } else {
        invalidCount++;
      }
    }
    
    console.log(`ChipManager: Revalidation complete - ${validCount} valid, ${invalidCount} invalid words`);
    this.triggerChange();
  }

  /**
   * Delete a chip from the system
   */
  deleteChip(chipId) {
    const chipData = this.chips.get(chipId);
    if (chipData) {
      chipData.element.remove();
      this.chips.delete(chipId);
      this.triggerChange();
    }
  }

  /**
   * Move a chip between containers and update its activities
   */
  moveChip(chipId, fromActivity, toActivity) {
    const chipData = this.chips.get(chipId);
    if (!chipData) return;

    const fromContainer = this.containers.get(fromActivity);
    const toContainer = this.containers.get(toActivity);
    
    if (!toContainer) return;

    // Update chip activities (replace with target activity)
    // Map container ID to activity name
    const activityMapping = {
      'vocabulary': 'vocabulary',
      'spelling': 'spelling', 
      'phonics': 'phonics',
      'file-vocabulary': 'vocabulary',
      'file-spelling': 'spelling',
      'file-phonics': 'phonics'
    };
    
    const targetActivity = activityMapping[toActivity] || 'vocabulary';
    chipData.activities = [targetActivity];
    chipData.containerId = toActivity;
    
    // Update visual appearance
    updateChipAppearance(chipData.element, chipData.activities);
    
    // Move element
    toContainer.appendChild(chipData.element);
    toContainer.classList.remove('empty');
    
    // Check if source container is now empty
    if (fromContainer && fromContainer.children.length === 0) {
      fromContainer.classList.add('empty');
    }

    this.triggerChange();
  }

  /**
   * Register a container for an activity
   */
  registerContainer(activity, containerElement) {
    this.containers.set(activity, containerElement);
    
    // Setup drop handler for this container
    const originalOnDrop = (chipId, word, targetActivity, chipElement) => {
      const currentChip = this.chips.get(chipId);
      if (currentChip) {
        this.moveChip(chipId, currentChip.containerId, targetActivity);
      }
    };

    // Update container with drop functionality
    containerElement.addEventListener('dragover', handleDragOver);
    containerElement.addEventListener('drop', (e) => handleDrop(e, activity, originalOnDrop));
    containerElement.addEventListener('dragenter', handleDragEnter);
    containerElement.addEventListener('dragleave', handleDragLeave);
  }

  /**
   * Get all chips data
   */
  getAllChips() {
    const result = {};
    for (const [activity, container] of this.containers) {
      result[activity] = [];
    }
    
    for (const [chipId, chipData] of this.chips) {
      const activity = chipData.containerId;
      if (result[activity]) {
        result[activity].push({
          id: chipId,
          word: chipData.word,
          activities: chipData.activities
        });
      }
    }
    
    return result;
  }

  /**
   * Load chips from data (e.g., from file upload)
   */
  loadChips(words, targetActivity = 'vocabulary') {
    words.forEach(word => {
      if (typeof word === 'string' && word.trim()) {
        this.addChip(word.trim(), [targetActivity], targetActivity);
      }
    });
  }

  /**
   * Update activity states for a word group and refresh all chips in that group
   */
  updateGroupActivities(groupId, activities) {
    // Update stored activity state
    this.activityStates.set(groupId, { ...activities });
    
    // Get active activities array for color coding
    const activeActivities = Object.keys(activities).filter(key => activities[key]);
    
    // Update all chips in this group
    for (const [chipId, chipData] of this.chips) {
      if (chipData.containerId === groupId) {
        // Update chip activities
        chipData.activities = [...activeActivities];
        
        // Update visual appearance
        updateChipAppearance(chipData.element, chipData.activities);
        
        // Update activity dots if multiple activities
        this.updateChipActivityDots(chipData.element, chipData.activities);
      }
    }
    
    this.triggerChange();
  }

  /**
   * Update activity dots on a chip element
   */
  updateChipActivityDots(chipElement, activities) {
    // Remove existing dots container
    const existingDots = chipElement.querySelector('.activity-dots');
    this.removeElementSafely(existingDots);
    
    // Add new dots if multiple activities
    if (activities.length > 1) {
      const dotsContainer = this.createDiv('activity-dots');
      
      activities.forEach(activity => {
        const dot = this.createDiv(`activity-dot ${activity === 'vocabulary' ? 'vocab' : activity}`);
        dotsContainer.appendChild(dot);
      });
      
      // Insert before delete button if it exists, otherwise append
      const deleteBtn = chipElement.querySelector('.delete-btn');
      this.insertElement(chipElement, dotsContainer, deleteBtn);
    }
  }

  /**
   * Validate that at least one activity is enabled for a group
   */
  validateGroupActivities(activities) {
    return Object.values(activities).some(enabled => enabled);
  }

  /**
   * Get current activity states for all groups
   */
  getActivityStates() {
    return new Map(this.activityStates);
  }

  /**
   * Validate word against AssetService database
   * @param {string} word - Word to validate
   * @returns {Object} Validation result with word data or suggestions
   */
  validateWord(word) {
    if (!this.isValidWordString(word)) {
      return this.createValidationResult(false, word, {
        error: 'Word is empty or invalid'
      });
    }

    const normalizedWord = this.normalizeWord(word);

    if (!this.assetServiceInitialized) {
      console.warn('ChipManager.validateWord: AssetService not initialized');
      return this.createValidationResult(true, normalizedWord, {
        warning: 'Word validation unavailable'
      });
    }

    try {
      const wordData = assetService.getWordWithAssets(normalizedWord);
      
      if (wordData) {
        return this.createValidationResult(true, normalizedWord, {
          wordData: wordData
        });
      } else {
        // Word not found - get suggestions for potential typos
        const suggestions = this.getSuggestions(normalizedWord);
        return this.createValidationResult(false, normalizedWord, {
          error: `Word '${normalizedWord}' not found in database`,
          suggestions: suggestions
        });
      }
    } catch (error) {
      console.error('ChipManager.validateWord error:', error);
      return this.createValidationResult(true, normalizedWord, {
        warning: 'Word validation failed',
        error: error.message
      });
    }
  }

  /**
   * Get word suggestions for typo detection and autocomplete
   * @param {string} word - Input word to find suggestions for
   * @param {number} maxSuggestions - Maximum number of suggestions to return
   * @returns {Array} Array of suggested words
   */
  getSuggestions(word, maxSuggestions = 5) {
    if (!this.assetServiceInitialized || !this.isValidWordString(word)) {
      return [];
    }

    try {
      const normalizedWord = this.normalizeWord(word);
      const suggestions = [];

      // Use AssetService's search functionality for partial matches
      const searchResults = assetService.searchWords(normalizedWord, maxSuggestions * 2);
      
      // Filter and rank suggestions by similarity
      for (const result of searchResults) {
        const resultWord = result.word.toLowerCase();
        
        // Exact match (shouldn't happen as validation would have passed)
        if (resultWord === normalizedWord) continue;
        
        // Starts with the input (high priority)
        if (resultWord.startsWith(normalizedWord)) {
          suggestions.push({ word: result.word, score: 3, reason: 'starts_with' });
        }
        // Contains the input (medium priority)
        else if (resultWord.includes(normalizedWord)) {
          suggestions.push({ word: result.word, score: 2, reason: 'contains' });
        }
        // Edit distance similarity (lower priority)
        else if (this.calculateEditDistance(normalizedWord, resultWord) <= 2) {
          suggestions.push({ word: result.word, score: 1, reason: 'similar' });
        }
      }

      // Sort by score (descending) and return top suggestions
      return suggestions
        .sort((a, b) => b.score - a.score)
        .slice(0, maxSuggestions)
        .map(suggestion => suggestion.word);
        
    } catch (error) {
      console.error('ChipManager.getSuggestions error:', error);
      return [];
    }
  }


  /**
   * Show asset preview tooltip for valid words
   * @param {HTMLElement} chipElement - Chip element to show preview for
   * @param {Object} wordData - Word data from AssetService
   */
  showAssetPreview(chipElement, wordData) {
    if (!chipElement || !wordData) return;

    // Remove existing tooltip
    this.hideAssetPreview(chipElement);

    // Create tooltip container
    const tooltip = this.createDiv('asset-preview-tooltip');
    tooltip.setAttribute('role', 'tooltip');
    tooltip.setAttribute('aria-hidden', 'true');
    
    // Build tooltip content
    const content = this.createDiv('tooltip-content');
    
    // Word title
    const title = this.createDiv('tooltip-title', wordData.word);
    content.appendChild(title);
    
    // Asset indicators
    const indicators = this.createDiv('asset-indicators');
    
    if (wordData.has_image) {
      const imageIcon = this.createMaterialIcon('image', 'material-symbols-outlined tooltip-icon', 'Image available');
      indicators.appendChild(imageIcon);
    }
    
    if (wordData.has_audio) {
      const audioIcon = this.createMaterialIcon('volume_up', 'material-symbols-outlined tooltip-icon', 'Audio available');
      indicators.appendChild(audioIcon);
    }
    
    content.appendChild(indicators);
    
    // Category and frequency info
    const meta = this.createDiv('tooltip-meta', `${wordData.category} • Level ${wordData.frequency_score}`);
    content.appendChild(meta);
    
    tooltip.appendChild(content);
    
    // Position tooltip
    document.body.appendChild(tooltip);
    chipElement.setAttribute('data-has-tooltip', 'true');
    
    // Position calculation
    const chipRect = chipElement.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    
    // Position above chip with horizontal centering
    let left = chipRect.left + (chipRect.width / 2) - (tooltipRect.width / 2);
    let top = chipRect.top - tooltipRect.height - 8;
    
    // Keep tooltip in viewport
    if (left < 8) left = 8;
    if (left + tooltipRect.width > window.innerWidth - 8) {
      left = window.innerWidth - tooltipRect.width - 8;
    }
    if (top < 8) {
      top = chipRect.bottom + 8; // Position below if no space above
    }
    
    tooltip.style.left = left + 'px';
    tooltip.style.top = top + 'px';
    tooltip.setAttribute('aria-hidden', 'false');
    
    // Auto-hide after timeout
    setTimeout(() => {
      this.hideAssetPreview(chipElement);
    }, UI_TIMEOUTS.TOOLTIP_AUTO_HIDE);
  }

  /**
   * Hide asset preview tooltip
   * @param {HTMLElement} chipElement - Chip element to hide tooltip for
   */
  hideAssetPreview(chipElement) {
    if (!chipElement) return;
    
    const existingTooltip = document.querySelector('.asset-preview-tooltip');
    if (existingTooltip) {
      existingTooltip.remove();
    }
    chipElement.removeAttribute('data-has-tooltip');
  }

  /**
   * Clear all chips
   */
  clearAll() {
    for (const chipData of this.chips.values()) {
      chipData.element.remove();
    }
    this.chips.clear();
    
    // Add empty class to all containers
    for (const container of this.containers.values()) {
      container.classList.add('empty');
    }
    
    this.triggerChange();
  }
}

// Export for ES6 modules
export {
  createChipContainer,
  ChipManager
};

