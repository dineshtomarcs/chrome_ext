// content-script.ts
/**
 * Extracts all text and images from the page and sends them to the background script
 */
function extractTextAndImages() {
  const images = Array.from(document.images).map((img) => img.src);
  const text = document.body.innerText;
  chrome.runtime.sendMessage({
    type: 'PAGE_DATA',
    data: { text, images },
  });
}

// Global state to track if paragraph selection is active
let isParagraphSelectionActive = false;
let paragraphSelectionHandler: ((event: Event) => void) | null = null;

/**
 * Allows user to select a paragraph and sends it to the background for processing
 */
function enableParagraphSelection() {
  // If already active, don't add another listener
  if (isParagraphSelectionActive) {
    alert('Paragraph selection is already active. Click a paragraph to select it.');
    return;
  }

  // Set state to active
  isParagraphSelectionActive = true;
  
  // Create the event handler function
  paragraphSelectionHandler = function(event: Event) {
    const target = event.target as HTMLElement;
    if (target && target.nodeName === 'P') {
      event.preventDefault();
      event.stopPropagation();
      
      const paragraph = target.innerText;
      console.log('🟢 Content script sending paragraph:', paragraph);
      
      // Send the paragraph to background script
      chrome.runtime.sendMessage({ 
        type: 'PROCESS_PARAGRAPH', 
        text: paragraph 
      });
      
      // Disable paragraph selection after successful selection
      disableParagraphSelection();
    }
  };

  // Add the event listener
  document.body.addEventListener('click', paragraphSelectionHandler, true);
  
  // Show alert only once
  alert('Click a paragraph to process it.');
}

/**
 * Disables paragraph selection and cleans up event listeners
 */
function disableParagraphSelection() {
  if (isParagraphSelectionActive && paragraphSelectionHandler) {
    document.body.removeEventListener('click', paragraphSelectionHandler, true);
    isParagraphSelectionActive = false;
    paragraphSelectionHandler = null;
    console.log('🟢 Paragraph selection disabled');
  }
}

/**
 * Listen for messages from background or popup
 */
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'EXTRACT_PAGE_DATA') {
    extractTextAndImages();
  }
  if (message.type === 'ENABLE_PARAGRAPH_SELECTION') {
    enableParagraphSelection();
  }
  if (message.type === 'REPLACE_PARAGRAPH') {
    const paragraphs = Array.from(document.getElementsByTagName('p'));
    for (const p of paragraphs) {
      if (p.innerText === message.original) {
        p.innerText = message.replacement;
        break;
      }
    }
  }
});