// background.ts
/**
 * Background script for Chrome extension
 * Handles API requests and messaging
 */

// =============================================================================
// API CONFIGURATION - UPDATE THESE VALUES TO CONNECT TO YOUR API
// =============================================================================
const API_CONFIG = {
  // Change this to your actual API domain
  baseUrl: 'https://your-api-domain.com',
  
  // Change this to your API endpoint path
  endpoint: '/api/process-paragraph',
  
  // HTTP method (usually POST)
  method: 'POST',
  
  // Default headers (add any API keys or other headers here)
  headers: {
    'Content-Type': 'application/json',
    // Example: 'X-API-Key': 'your-api-key-here',
    // Example: 'Custom-Header': 'your-value-here',
  }
};

// =============================================================================
// EXPECTED API REQUEST FORMAT:
// POST /api/process-paragraph
// {
//   "text": "the selected paragraph text",
//   "paragraph": "the selected paragraph text"  // duplicate for compatibility
// }
//
// EXPECTED API RESPONSE FORMAT:
// {
//   "replacement": "the processed/modified text to replace the original",
//   // OR alternatively any of these fields:
//   "data": { "replacement": "..." },
//   "processed_text": "..."
// }
// =============================================================================

/**
 * Process paragraph with external API
 */
async function processWithAPI(paragraphText: string, userToken?: string) {
  try {
    console.log('🟢 Processing paragraph with API:', paragraphText);
    
    const requestHeaders: Record<string, string> = { ...API_CONFIG.headers };
    
    // Add authorization header if user token is available
    if (userToken) {
      requestHeaders['Authorization'] = `Bearer ${userToken}`;
    }

    const response = await fetch(`${API_CONFIG.baseUrl}${API_CONFIG.endpoint}`, {
      method: API_CONFIG.method,
      headers: requestHeaders,
      body: JSON.stringify({ 
        text: paragraphText,
        paragraph: paragraphText 
      }),
    });

    const result = await response.json();
    
    if (response.ok) {
      console.log('🟢 API processing successful:', result);
      return {
        success: true,
        data: result,
        replacement: result.replacement || result.data?.replacement || result.processed_text
      };
    } else {
      throw new Error(result.message || `API request failed with status ${response.status}`);
    }
  } catch (error) {
    console.error('🔴 API processing error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error processing paragraph'
    };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  console.log('🟢 Background script received message:', message);
  if (message.type === 'EXTRACT_PAGE_DATA') {
    let responseSent = false;
    
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      console.log('🟢 Active tabs:', tabs);

      if (tabs[0]?.id) {
        console.log('🟢 Executing content script on tab:', tabs[0].id);
        chrome.scripting.executeScript({
          target: { tabId: tabs[0].id },
          files: ['content-script.js'],
        }).then(() => {
          console.log('🟢 Content script executed successfully');
          // Now send the message to trigger extraction
          console.log('🟢 Sending EXTRACT_PAGE_DATA message to content script');
          if (tabs[0]?.id) {
            chrome.tabs.sendMessage(tabs[0].id, { type: 'EXTRACT_PAGE_DATA' });
          }
        }).catch((error) => {
          console.error('🔴 Error executing content script:', error);
          if (!responseSent) {
            sendResponse({ error: 'Failed to execute content script', details: error.message });
            responseSent = true;
          }
        });
      }
    });
    
    // Set up a listener for the PAGE_DATA response
    const messageListener = (responseMessage: any) => {
      if (responseMessage.type === 'PAGE_DATA') {
        console.log('🟢 Background script received PAGE_DATA:', responseMessage.data);
        if (!responseSent) {
          sendResponse({ 
            status: 'success', 
            data: responseMessage.data,
            message: 'Page data extracted successfully'
          });
          responseSent = true;
        }
        // Remove the listener since we got our response
        chrome.runtime.onMessage.removeListener(messageListener);
      }
    };
    
    chrome.runtime.onMessage.addListener(messageListener);
    
    // Set a timeout in case the content script doesn't respond
    setTimeout(() => {
      if (!responseSent) {
        sendResponse({ 
          status: 'timeout', 
          error: 'Content script did not respond within timeout',
          message: 'Extraction timed out'
        });
        responseSent = true;
        chrome.runtime.onMessage.removeListener(messageListener);
      }
    }, 10000); // 10 second timeout
    
    return true;
  }

  if (message.type === 'ENABLE_PARAGRAPH_SELECTION') {
    console.log('🟢 Background script received ENABLE_PARAGRAPH_SELECTION');

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        console.log('🟢 Executing content script for tab:', tabs[0].id);
        chrome.scripting.executeScript({
          target: { tabId: tabs[0].id },
          files: ['content-script.js'],
        }).then(() => {
          if (tabs[0]?.id) {
            chrome.tabs.sendMessage(tabs[0].id, {
              type: 'ENABLE_PARAGRAPH_SELECTION'
            });
            // Send success response after successfully enabling paragraph selection
            sendResponse({
              status: 'success',
              message: 'Paragraph selection enabled successfully'
            });
          }
        }).catch((error) => {
          console.error('🔴 Error executing content script:', error);
          // Send error response if script execution fails
          sendResponse({
            status: 'error',
            message: 'Failed to enable paragraph selection',
            error: error.message
          });
        });
      } else {
        // No active tab found
        sendResponse({
          status: 'error',
          message: 'No active tab found'
        });
      }
    });

    return true;
  }

  // Paragraph came back from content script
  if (message.type === 'PROCESS_PARAGRAPH') {
    console.log('🟢 Background received PROCESS_PARAGRAPH:', message);

    // Send the paragraph data back to the content script immediately
    sendResponse({ 
      status: 'success', 
      paragraph: message.text 
    });

    // Also send message to popup to update the UI (only if popup is open)
    try {
      chrome.runtime.sendMessage({
        type: 'PROCESS_PARAGRAPH_RESPONSE',
        paragraph: message.text
      }, (_response) => {
        if (chrome.runtime.lastError) {
          console.log('🟢 Popup not available (closed), storing paragraph for later retrieval');
          // Store the paragraph for when popup opens later
          chrome.storage.local.set({
            selectedParagraph: message.text,
            timestamp: Date.now()
          });
        }
      });
    } catch (error) {
      console.log('🟢 Error sending to popup, storing paragraph:', error);
      chrome.storage.local.set({
        selectedParagraph: message.text,
        timestamp: Date.now()
      });
    }

    // Process with API automatically
    (async () => {
      try {
        // Get user token from storage for API authentication
        chrome.storage.local.get(['user'], async (result: { user?: { token?: string } }) => {
          const userToken = result.user?.token;
          
          const apiResult = await processWithAPI(message.text, userToken);
          
          if (apiResult.success && apiResult.replacement) {
            console.log('🟢 API processing complete, sending replacement to content script');
            
            // Send replacement back to content script to replace the original paragraph
            chrome.tabs.sendMessage(_sender.tab!.id!, {
              type: 'REPLACE_PARAGRAPH',
              original: message.text,
              replacement: apiResult.replacement,
            });
          } else {
            console.log('🟡 API processing failed or no replacement provided:', apiResult.error);
          }
        });
      } catch (error) {
        console.error('🔴 Error in API processing flow:', error);
      }
    })();
  }

}); 