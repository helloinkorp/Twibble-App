# Twibble App Expansion Items

**Document Purpose**: Record planned features and development roadmap for future implementation
**Created**: 2025-09-19
**Status**: Planning Phase

---

## 1. Worksheet Generator Function

### Overview
Downloadable PDF worksheet generation from lesson data for classroom use.

### Technical Requirements

#### Data Interface
```javascript
// Lesson data structure for worksheet generation:
const lessonData = {
  id: "lesson-uuid",
  title: "Lesson Title",
  schedule: {
    days: [
      {
        day: 1,
        words: [
          {
            word: "example",
            activities: ["vocabulary", "spelling"], // Which activities enabled
            imageUrl: "supabase-url",
            audioUrl: "supabase-url"
          }
        ]
      }
    ]
  }
};
```

#### Function Signature
```javascript
// Function to implement:
function generateWorksheet(lessonData, options) {
  // options: {
  //   day: 1,
  //   activityTypes: ['vocabulary'],
  //   format: 'pdf',
  //   worksheetType: 'practice|assessment|review'
  // }
  // return: PDF blob or download URL
}
```

#### Integration Point
- **File**: `src/pages/create-lesson.html`
- **Location**: Line ~2200 (lesson summary section)
- **Current State**: Placeholder section exists with "Coming Soon" message
- **Action**: Replace placeholder with actual worksheet generator call

#### Developer Requirements
**Assets to Share**:
- Design_system.md (colors, fonts, spacing)
- Logo and brand assets (logo.png)
- Sample lesson data for testing
- Current lesson data structure documentation

**Output Requirements**:
- PDF format with proper branding
- Multiple worksheet types (practice, assessment, review)
- Printable layout optimized for classroom use
- Include images from Supabase where appropriate

---

## 2. New Lesson Activity Variants (Gamification)

### Overview
Multiple engaging formats for the same learning objectives beyond current flip cards.

### Architecture Design

#### Activity Variant Selection System
```javascript
// Teacher lesson creation - variant selection:
const activityConfig = {
    vocabulary: {
        enabled: true,
        variants: ['flip-cards', 'memory-match', 'word-race', 'story-builder'],
        defaultVariant: 'flip-cards'
    },
    phonics: {
        enabled: true,
        variants: ['chunk-assembly', 'sound-game'], // Future expansion
        defaultVariant: 'chunk-assembly'
    },
    spelling: {
        enabled: true,
        variants: ['letter-assembly', 'typing-challenge'], // Future expansion
        defaultVariant: 'letter-assembly'
    }
};
```

#### Enhanced Activity Router
```javascript
// Student activity routing with variants:
function loadVocabularyActivity(words, variant = 'flip-cards') {
    switch(variant) {
        case 'flip-cards':
            return new FlipCardActivity(words); // Current
        case 'memory-match':
            return new MemoryMatchActivity(words); // New
        case 'word-race':
            return new WordRaceActivity(words); // New
        case 'story-builder':
            return new StoryBuilderActivity(words); // New
        default:
            return new FlipCardActivity(words); // Fallback
    }
}
```

### Planned Vocabulary Variants

#### 1. Word Race/Speed Challenge
- **Concept**: Rapid-fire vocabulary recognition with timer
- **Interaction**: Quick tap correct image for spoken word
- **Progression**: Score-based with streaks and time bonuses
- **Difficulty**: LOW (similar to current MCQ structure)
- **Implementation**: 3-4 days

#### 2. Memory Match Game
- **Concept**: Match word images to text cards
- **Interaction**: Grid of face-down cards, flip to find pairs
- **Progression**: Complete all pairs to advance
- **Difficulty**: MEDIUM (requires card grid system)
- **Implementation**: 1 week

#### 3. Story Builder
- **Concept**: Use vocabulary words to build simple stories
- **Interaction**: Drag vocabulary words into story templates
- **Progression**: Complete story, hear it read aloud with TTS
- **Difficulty**: HIGH (requires story templates and complex UI)
- **Implementation**: 1-2 weeks

#### 4. Vocabulary Bingo
- **Concept**: Traditional bingo with word recognition
- **Interaction**: 3x3 grid, mark squares when word is called
- **Progression**: Get 3 in a row to win
- **Difficulty**: MEDIUM (requires bingo logic)
- **Implementation**: 1 week

### Teacher Experience Enhancement
```html
<!-- Add to Manual Entry accordion in create-lesson.html -->
<div class="activity-variants">
    <h4>Vocabulary Teaching Style:</h4>
    <label><input type="radio" name="vocab-variant" value="flip-cards" checked> Classic Cards</label>
    <label><input type="radio" name="vocab-variant" value="word-race"> Speed Challenge</label>
    <label><input type="radio" name="vocab-variant" value="memory-match"> Memory Game</label>
    <label><input type="radio" name="vocab-variant" value="story-builder"> Story Builder</label>
</div>
```

### ChipManager Integration
```javascript
// Word chips show selected variants with visual indicators:
createWordChip(word, {
    activities: ['vocabulary'],
    variants: { vocabulary: 'memory-match' }, // New property
    // Visual indicator: game controller icon for game variants
});
```

### Implementation Priority
1. **Phase 1**: Word Race (lowest complexity, highest engagement)
2. **Phase 2**: Memory Match (moderate complexity, classic appeal)
3. **Phase 3**: Story Builder (highest educational value)
4. **Phase 4**: Vocabulary Bingo + seasonal variants

---

## 3. Photo Capture and OCR Function

### Overview
Replace current "Take Photo" placeholder with actual camera capture and text recognition.

### Current State
- **File**: `src/pages/create-lesson.html`
- **Location**: "Take Photo" accordion (was "Advanced Options")
- **Status**: Placeholder buttons exist but disabled
- **UI**: Two buttons - "Take Photo" and "Upload Photo"

### Technical Requirements

#### Camera API Integration
```javascript
// Browser camera access:
navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment' } // Use back camera on mobile
}).then(stream => {
    // Display camera feed
    // Capture image on button press
});
```

#### OCR Implementation Options
1. **Tesseract.js** (Client-side, privacy-focused)
   ```javascript
   import Tesseract from 'tesseract.js';

   Tesseract.recognize(imageBlob, 'eng')
     .then(({ data: { text } }) => {
       // Process extracted text into word list
     });
   ```

2. **Google Vision API** (Cloud-based, higher accuracy)
3. **Azure Computer Vision** (Alternative cloud option)

#### Integration Points
- **Photo Capture**: Replace disabled buttons with functional camera interface
- **OCR Processing**: Extract text and convert to word chips
- **Word Processing**: Parse extracted text using existing file upload logic
- **Error Handling**: Handle poor image quality, no text detected

### User Experience Flow
1. Teacher clicks "Take Photo" in accordion
2. Camera permission requested and granted
3. Camera viewfinder displayed with capture button
4. Image captured and processed with OCR
5. Extracted words displayed for review and editing
6. Words added to lesson via existing ChipManager system

### Privacy Considerations
- Use client-side OCR (Tesseract.js) to avoid sending images to external servers
- Clear camera permissions after use
- No image storage - process and discard immediately

---

## 4. Student Test Feature (Details Pending)

### Overview
Testing functionality option for students to assess learning progress.

### Current Information
- **Status**: Requirements to be provided later
- **Integration Point**: Student dashboard or activities page
- **Purpose**: Assessment and progress tracking

### Placeholder for Future Details
- Test format (multiple choice, fill-in-blank, etc.)
- Scoring system
- Progress tracking integration
- Teacher reporting features
- Adaptive difficulty
- Time limits and constraints

---

## Implementation Timeline

### Near-term (Next 1-2 months)
1. **Photo OCR Function** - High impact, fills current placeholder
2. **First Activity Variant** (Word Race) - Quick win for engagement

### Medium-term (2-6 months)
1. **Worksheet Generator** - Teacher-requested feature
2. **Additional Activity Variants** - Memory Match, Vocabulary Bingo

### Long-term (6+ months)
1. **Advanced Activity Variants** - Story Builder
2. **Student Test Feature** - Comprehensive assessment system
3. **Seasonal/Themed Variants** - Holiday vocabulary games

---

## Integration Notes

### Existing Architecture Compatibility
- All expansions designed to work with current ES6 module system
- ChipManager and NavigationManager integration maintained
- Design_system.md compliance required for all new features
- localStorage-first architecture preserved
- No breaking changes to existing functionality

### Development Coordination
- Each expansion item can be developed independently
- Modular architecture supports parallel development
- Clear integration points defined for external developers
- Comprehensive testing required before integration

---

*This document will be updated as requirements are refined and implementation progresses.*