/**
 * Fallback API Configuration Example
 * Copy this to fallback-config.js and update with your actual API keys
 * 
 * SECURITY WARNING: Never commit actual API keys to version control
 * Use environment variables or secure configuration management in production
 */

// Example configuration for production deployment
window.TwibbleConfig = {
    // Pixabay API Configuration
    PIXABAY_API_KEY: 'your-pixabay-api-key-here',
    
    // ElevenLabs API Configuration  
    ELEVENLABS_API_KEY: 'your-elevenlabs-api-key-here',
    
    // Feature flags
    ENABLE_PIXABAY_FALLBACK: true,
    ENABLE_ELEVENLABS_FALLBACK: true,
    
    // Development mode settings
    DEVELOPMENT_MODE: false, // Set to true for mock responses
    LOG_LEVEL: 'info' // 'debug', 'info', 'warn', 'error'
};

// Development configuration (safe for version control)
const DEVELOPMENT_CONFIG = {
    PIXABAY_API_KEY: 'mock-dev-key',
    ELEVENLABS_API_KEY: 'mock-dev-key',
    ENABLE_PIXABAY_FALLBACK: false,
    ENABLE_ELEVENLABS_FALLBACK: false,
    DEVELOPMENT_MODE: true,
    LOG_LEVEL: 'debug'
};

// Auto-detect environment and apply appropriate configuration
if (!window.TwibbleConfig) {
    console.log('Using development fallback configuration');
    window.TwibbleConfig = DEVELOPMENT_CONFIG;
}

export { DEVELOPMENT_CONFIG };
export default window.TwibbleConfig;