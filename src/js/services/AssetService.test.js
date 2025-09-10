/**
 * AssetService Fallback System Tests
 * Tests the comprehensive fallback API integration
 */

import { AssetService } from './AssetService.js';

class AssetServiceFallbackTests {
    constructor() {
        this.testResults = [];
        this.assetService = new AssetService();
    }

    /**
     * Run all fallback system tests
     */
    async runAllTests() {
        console.log('🧪 Starting AssetService Fallback Tests...\n');

        // Setup development environment
        this.setupTestEnvironment();

        try {
            // Initialize the service
            await this.assetService.initialize();

            // Run test suite
            await this.testRetryMechanism();
            await this.testImageFallback();
            await this.testAudioFallback();
            await this.testAssetWithFallback();
            await this.testConfigurationManagement();
            await this.testStatisticsTracking();
            await this.testErrorHandling();
            
            this.printResults();
            
        } catch (error) {
            console.error('❌ Test suite failed to initialize:', error);
        }
    }

    /**
     * Setup test environment with mock configuration
     */
    setupTestEnvironment() {
        window.TwibbleConfig = {
            PIXABAY_API_KEY: 'test-mock-key',
            ELEVENLABS_API_KEY: 'test-mock-key',
            DEVELOPMENT_MODE: true
        };

        console.log('✅ Test environment configured');
    }

    /**
     * Test retry mechanism with exponential backoff
     */
    async testRetryMechanism() {
        console.log('🔄 Testing retry mechanism...');

        let attemptCount = 0;
        const mockApiCall = () => {
            attemptCount++;
            if (attemptCount < 3) {
                return Promise.reject(new Error('Simulated API failure'));
            }
            return Promise.resolve('Success on attempt 3');
        };

        try {
            const result = await this.assetService.retryWithBackoff(mockApiCall, 3);
            this.addTestResult('Retry mechanism', result === 'Success on attempt 3', 
                'Should succeed after multiple attempts');
        } catch (error) {
            this.addTestResult('Retry mechanism', false, `Failed: ${error.message}`);
        }
    }

    /**
     * Test image fallback functionality
     */
    async testImageFallback() {
        console.log('🖼️ Testing image fallback...');

        try {
            const imageUrl = await this.assetService.getFallbackImage('cat', 'concrete_nouns');
            
            const success = imageUrl && (
                imageUrl.includes('mock-pixabay') || 
                imageUrl.includes('placeholder')
            );
            
            this.addTestResult('Image fallback', success, 
                `Should return mock URL or placeholder, got: ${imageUrl}`);
                
        } catch (error) {
            this.addTestResult('Image fallback', false, `Failed: ${error.message}`);
        }
    }

    /**
     * Test audio fallback functionality  
     */
    async testAudioFallback() {
        console.log('🔊 Testing audio fallback...');

        try {
            const audioUrl = await this.assetService.getFallbackAudio('hello', 'concrete_nouns');
            
            const success = audioUrl && (
                audioUrl.includes('mock-elevenlabs') || 
                audioUrl.includes('placeholder')
            );
            
            this.addTestResult('Audio fallback', success,
                `Should return mock URL or placeholder, got: ${audioUrl}`);
                
        } catch (error) {
            this.addTestResult('Audio fallback', false, `Failed: ${error.message}`);
        }
    }

    /**
     * Test comprehensive asset retrieval with fallback
     */
    async testAssetWithFallback() {
        console.log('📦 Testing comprehensive asset fallback...');

        try {
            // Test with a word that should exist in the database
            const wordData = this.assetService.getWordWithAssets('cat');
            
            if (!wordData) {
                this.addTestResult('Asset with fallback', false, 'Test word not found in database');
                return;
            }

            // Test the new async fallback methods
            const imageUrl = await wordData.getImageWithFallback();
            const audioUrl = await wordData.getAudioWithFallback();

            const imageSuccess = imageUrl && typeof imageUrl === 'string';
            const audioSuccess = audioUrl && typeof audioUrl === 'string';

            this.addTestResult('Asset with fallback (image)', imageSuccess,
                `Should return image URL, got: ${imageUrl}`);
            this.addTestResult('Asset with fallback (audio)', audioSuccess,
                `Should return audio URL, got: ${audioUrl}`);

        } catch (error) {
            this.addTestResult('Asset with fallback', false, `Failed: ${error.message}`);
        }
    }

    /**
     * Test configuration management
     */
    async testConfigurationManagement() {
        console.log('⚙️ Testing configuration management...');

        try {
            // Test initial configuration
            const initialStatus = this.assetService.getStatus();
            const initialPixabay = initialStatus.fallback_config.pixabay_enabled;

            // Test configuration change
            this.assetService.configureFallbackApis({ 
                pixabay: !initialPixabay,
                elevenlabs: true
            });

            const updatedStatus = this.assetService.getStatus();
            const configChanged = updatedStatus.fallback_config.pixabay_enabled !== initialPixabay;

            this.addTestResult('Configuration management', configChanged,
                'Should update API configuration settings');

        } catch (error) {
            this.addTestResult('Configuration management', false, `Failed: ${error.message}`);
        }
    }

    /**
     * Test statistics tracking
     */
    async testStatisticsTracking() {
        console.log('📊 Testing statistics tracking...');

        try {
            // Reset stats for clean test
            this.assetService.resetFallbackStats();
            
            // Trigger some fallback requests
            await this.assetService.getFallbackImage('test', 'concrete_nouns');
            await this.assetService.getFallbackAudio('test', 'concrete_nouns');

            const stats = this.assetService.getFallbackStats();
            
            const hasStats = stats.total_fallback_requests > 0;
            const hasHealthAssessment = stats.fallback_health && typeof stats.fallback_health === 'string';

            this.addTestResult('Statistics tracking', hasStats,
                `Should track fallback requests, total: ${stats.total_fallback_requests}`);
            this.addTestResult('Health assessment', hasHealthAssessment,
                `Should provide health assessment: ${stats.fallback_health}`);

        } catch (error) {
            this.addTestResult('Statistics tracking', false, `Failed: ${error.message}`);
        }
    }

    /**
     * Test error handling and resilience
     */
    async testErrorHandling() {
        console.log('🛡️ Testing error handling...');

        try {
            // Test with invalid word
            const result1 = await this.assetService.getAssetWithFallback('nonexistentword12345', 'image');
            const hasPlaceholder1 = result1 && result1.includes('placeholder');

            // Test with null input
            const result2 = await this.assetService.getAssetWithFallback(null, 'audio');
            const hasPlaceholder2 = result2 && result2.includes('placeholder');

            this.addTestResult('Error handling (invalid word)', hasPlaceholder1,
                'Should return placeholder for invalid words');
            this.addTestResult('Error handling (null input)', hasPlaceholder2,
                'Should handle null input gracefully');

        } catch (error) {
            this.addTestResult('Error handling', false, `Failed: ${error.message}`);
        }
    }

    /**
     * Add test result
     * @param {string} testName - Name of the test
     * @param {boolean} passed - Whether test passed
     * @param {string} details - Additional details
     */
    addTestResult(testName, passed, details) {
        this.testResults.push({
            name: testName,
            passed,
            details
        });

        const status = passed ? '✅' : '❌';
        console.log(`  ${status} ${testName}: ${details}`);
    }

    /**
     * Print comprehensive test results
     */
    printResults() {
        const passed = this.testResults.filter(r => r.passed).length;
        const total = this.testResults.length;
        const failedTests = this.testResults.filter(r => !r.passed);

        console.log(`\n📋 Test Results Summary:`);
        console.log(`   Passed: ${passed}/${total} tests`);
        console.log(`   Success Rate: ${((passed/total) * 100).toFixed(1)}%`);

        if (failedTests.length > 0) {
            console.log(`\n❌ Failed Tests:`);
            failedTests.forEach(test => {
                console.log(`   • ${test.name}: ${test.details}`);
            });
        }

        console.log(`\n📊 Fallback Statistics:`);
        const stats = this.assetService.getFallbackStats();
        console.log(`   Total Requests: ${stats.total_fallback_requests}`);
        console.log(`   Pixabay Success Rate: ${stats.pixabay_success_rate}`);
        console.log(`   ElevenLabs Success Rate: ${stats.elevenlabs_success_rate}`);
        console.log(`   System Health: ${stats.fallback_health}`);
    }

    /**
     * Demo fallback functionality
     */
    async runDemo() {
        console.log('\n🎮 AssetService Fallback Demo\n');
        
        // Setup
        await this.assetService.initialize();

        // Demo getting assets with fallback
        console.log('📖 Demonstrating word asset retrieval with fallbacks...\n');

        const testWords = ['cat', 'happy', 'run', 'friendship'];
        
        for (const word of testWords) {
            console.log(`🔍 Getting assets for word: "${word}"`);
            
            try {
                const wordData = this.assetService.getWordWithAssets(word);
                if (wordData) {
                    const imageUrl = await wordData.getImageWithFallback();
                    const audioUrl = await wordData.getAudioWithFallback();
                    
                    console.log(`   📷 Image: ${imageUrl.substring(0, 60)}${imageUrl.length > 60 ? '...' : ''}`);
                    console.log(`   🔊 Audio: ${audioUrl.substring(0, 60)}${audioUrl.length > 60 ? '...' : ''}`);
                } else {
                    console.log(`   ❌ Word not found in database`);
                }
            } catch (error) {
                console.log(`   ❌ Error: ${error.message}`);
            }
            
            console.log('');
        }

        // Show statistics
        console.log('📊 Final Statistics:');
        const stats = this.assetService.getFallbackStats();
        console.log(`   Health: ${stats.fallback_health}`);
        console.log(`   Total Fallback Requests: ${stats.total_fallback_requests}`);
        console.log(`   Placeholder Usage: ${stats.placeholder_fallbacks}`);
    }
}

// Export for use in other modules
export { AssetServiceFallbackTests };

// Auto-run tests if loaded directly
if (typeof window !== 'undefined') {
    window.runAssetServiceFallbackTests = async () => {
        const tester = new AssetServiceFallbackTests();
        await tester.runAllTests();
    };

    window.runAssetServiceDemo = async () => {
        const tester = new AssetServiceFallbackTests();
        await tester.runDemo();
    };

    console.log('💡 AssetService fallback tests loaded. Run with:');
    console.log('   runAssetServiceFallbackTests() - Full test suite');
    console.log('   runAssetServiceDemo() - Interactive demonstration');
}