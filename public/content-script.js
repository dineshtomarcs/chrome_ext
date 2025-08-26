// content-script.js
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

/**
 * Allows user to select a paragraph and sends it to the background for processing
 */
function enableParagraphSelection() {
  
  document.body.style.cursor = 'pointer';
  document.body.style.outline = '2px solid #007bff';
  
  const handler = function(event) {
    const target = event.target;
    if (target && target.nodeName === 'P') {
      event.preventDefault();
      event.stopPropagation();

      const paragraph = target.innerText;

      // highlight temporarily
      target.style.backgroundColor = '#ffeb3b';

      // send back
      console.log('🟡 Content script: Sending PROCESS_PARAGRAPH to background');
      try {
        chrome.runtime.sendMessage({ type: 'PROCESS_PARAGRAPH', text: paragraph }, (response) => {
          if (chrome.runtime.lastError) {
            console.error('🟡 Content script: Error sending message:', chrome.runtime.lastError);
          } else {
            console.log('🟡 Content script: Message sent successfully');
          }
        });
      } catch (error) {
        console.error('🟡 Content script: Exception sending message:', error);
      }

      // cleanup
      document.body.removeEventListener('click', handler, true);
      document.body.style.cursor = '';
      document.body.style.outline = '';
    }
  };

  document.body.addEventListener('click', handler, true);
  if (!window.__paragraphSelectionAlertShown) {
    alert('Click a paragraph to process it.');
    window.__paragraphSelectionAlertShown = true;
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
    let replaced = false;
    
    for (const p of paragraphs) {
      if (p.innerText === message.original) {
        
        // Add visual feedback for the replacement
        p.style.backgroundColor = '#4caf50';
        p.style.padding = '10px';
        p.style.border = '2px solid #2e7d32';
        
        // Replace the text
        p.innerText = message.replacement;
        
        // Remove highlighting after a delay
        setTimeout(() => {
          p.style.backgroundColor = '';
          p.style.padding = '';
          p.style.border = '';
        }, 3000);
        
        replaced = true;
        break;
      }
    }
    
    if (!replaced) {
      console.warn('🟡 Content script: No matching paragraph found for replacement');
    }
  }
  
  if (message.type === 'RECESS_PARAGRAPH_ERROR') {
    console.error('🟡 Content script: Error processing paragraph:', message.error, message.details);
    alert(`Error processing paragraph: ${message.error}\nDetails: ${message.details}`);
  }
}); 