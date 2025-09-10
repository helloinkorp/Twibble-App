# AssetService Documentation

## Overview

The AssetService is the core service for the Twibble vocabulary learning app, providing access to 987 educational words with Supabase-hosted images, audio, and integrated phonics analysis.

## Features

- **Word Database**: Loads and manages 987 words from `consolidated_words.json`
- **Phonics Integration**: Parses and analyzes phonics chunks from markdown specification
- **Asset Management**: Handles Supabase URLs with fallback support
- **ES6 Module System**: Clean import/export pattern, no window object dependencies
- **Comprehensive Search**: Word lookup, category filtering, priority sorting
- **Error Handling**: Robust validation and error recovery
- **Singleton Pattern**: Shared instance for application-wide use

## Quick Start

```javascript
import assetService from './services/AssetService.js';

// Initialize the service (required before use)
await assetService.initialize();

// Get a word with all assets
const wordData = assetService.getWordWithAssets('Christmas');

// Analyze phonics patterns
const phonics = assetService.getPhonicsChunks('cat');

// Search words
const results = assetService.searchWords('run', 10);
```

## API Reference

### Core Methods

#### `initialize()` → `Promise<boolean>`
Initializes the service by loading word and phonics data. Must be called before using other methods.

#### `getWordWithAssets(word)` → `Object|null`
Retrieves complete word data including assets, metadata, and phonics analysis.

**Parameters:**
- `word` (string): Word to look up

**Returns:**
```javascript
{
  word: "Christmas",
  category: "concrete_nouns",
  image_url: "https://ozrjfegmexvxmuvhvfct.supabase.co/...",
  audio_url: "https://ozrjfegmexvxmuvhvfct.supabase.co/...",
  priority: "high",
  frequency_score: 10,
  has_image: true,
  has_audio: true,
  phonics_chunks: { /* phonics analysis */ },
  asset_fallbacks: { /* fallback URLs */ }
}
```

#### `getPhonicsChunks(word)` → `Object`
Analyzes word for phonics patterns and chunks.

**Returns:**
```javascript
{
  word: "cat",
  chunks_found: [
    { type: "word_family", chunk: "-at" }
  ],
  patterns: {
    word_families: ["-at"],
    digraphs: [],
    blends: [],
    // ... more patterns
  }
}
```

### Search & Filter Methods

#### `searchWords(query, limit = 50)` → `Array`
Search words by partial match, sorted by frequency score.

#### `getWordsByCategory(category)` → `Array`
Get all words in a specific category.

**Categories:**
- `concrete_nouns` (446 words)
- `abstract_terms` (178 words)  
- `action_verbs` (219 words)
- `adjectives` (144 words)

#### `getWordsByPriority(priority)` → `Array`
Get words by priority level (`high`, `medium`, `low`).

### Utility Methods

#### `getStatus()` → `Object`
Get service status and statistics.

#### `loadWordData()` → `Promise<Object>`
Load word database (called automatically by `initialize()`).

#### `loadPhonicsData()` → `Promise<Object>`
Load and parse phonics chunks (called automatically by `initialize()`).

## Data Sources

### Word Database
- **File**: `src/assets/consolidated_words.json`
- **Count**: 987 words
- **Structure**: Metadata + words object with Supabase URLs

### Phonics Data
- **File**: `src/assets/Complete List of Phonics Chunks.md`
- **Content**: K1/ESL phonics patterns organized by type
- **Categories**: Word families, digraphs, blends, vowel teams, etc.

## Integration Examples

### With Component System
```javascript
import assetService from '../services/AssetService.js';
import { createWordChip } from '../utils/word-chip.js';

class VocabularyComponent {
  async initialize() {
    await assetService.initialize();
    this.loadWords();
  }
  
  loadWords() {
    const words = assetService.getWordsByCategory('concrete_nouns');
    words.forEach(word => {
      const chip = createWordChip(word.word, word);
      this.container.appendChild(chip);
    });
  }
}
```

### With Navigation System
```javascript
import assetService from '../services/AssetService.js';

// In page initialization
await assetService.initialize();

// Use in lesson creation
const lessonWords = assetService.searchWords('cat', 5);
```

## Error Handling

The service includes comprehensive error handling:

- **Initialization Errors**: Network, file parsing, data validation
- **Method Errors**: Invalid parameters, uninitialized service
- **Data Errors**: Missing files, malformed JSON, empty results

All methods throw descriptive errors that can be caught and handled appropriately.

## Testing

Run the test suite:

1. **Browser**: Open `test-asset-service.html` in browser
2. **Import Test**: `import { runTests } from './AssetService.test.js'`
3. **Node**: Run the test file directly (with appropriate setup)

## Performance Notes

- **Lazy Loading**: Data loaded only when `initialize()` called
- **Memory Efficient**: Singleton pattern prevents multiple instances
- **Fast Lookup**: Object-based word storage for O(1) access
- **Batch Operations**: All initialization done in parallel

## File Structure

```
src/js/services/
├── AssetService.js          # Main service class
├── AssetService.test.js     # Test suite
├── test-asset-service.html  # Browser test page
└── README.md               # This documentation
```

## Dependencies

- **Native Browser APIs**: fetch(), JSON, String methods
- **ES6 Modules**: import/export system
- **No External Libraries**: Pure vanilla JavaScript implementation

## Browser Compatibility

- **ES6 Modules**: Chrome 61+, Firefox 60+, Safari 10.1+
- **Fetch API**: Chrome 42+, Firefox 39+, Safari 10.1+
- **Modern JavaScript**: Arrow functions, async/await, destructuring