import { useEffect, useState } from 'react'
import './App.css'

// admin@dummy.com
// dummy123

// I WAS GETTING THE PARAGRAPH FROM CONTENT SCRIPT TILL LAST CHAT

/**
 * User login state type
 */
type User = {
  readonly email: string;
  readonly token: string;
};

/**
 * Login form input type
 */
type LoginInput = {
  email: string;
  password: string;
};

/**
 * Main popup component for Chrome extension
 */
function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loginInput, setLoginInput] = useState<LoginInput>({ email: '', password: '' });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedParagraph, setSelectedParagraph] = useState<string>('');

  useEffect(() => {
    chrome.storage.local.get(['user'], (result: { user: User }) => {
      if (result.user) {
        setUser(result.user);
      }
    });
  }, []);

  /**
   * Handle login form submission
   */
  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch('https://dev-api.unlocklife.today/api/admin/dummy-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginInput.email,
          password: loginInput.password,
        }),
      });
      const result = await response.json();
      if (result.success !== true) {
        throw new Error(result.message || 'Login failed');
      }
      const data = result.data;
      if (!data.data.token) {
        throw new Error('No token returned');
      }
      const loggedInUser: User = { email: loginInput.email, token: data.data.token };
      chrome.storage.local.set({ user: loggedInUser }, () => {
        setUser(loggedInUser);
        setIsLoading(false);
      });
    } catch (err) {
      setError('Login failed. Please check your credentials.');
      setIsLoading(false);
    }
  };

  /**
   * Handle logout
   */
  const handleLogout = () => {
    chrome.storage.local.remove(['user'], () => {
      setUser(null);
    });
  };

  /**
   * Handle input change
   */
  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setLoginInput({ ...loginInput, [event.target.name]: event.target.value });
  };

  /**
   * Trigger extraction of text and images
   */
  const handleExtract = () => {
    console.log('🔵 Button clicked - sending EXTRACT_PAGE_DATA message');
    chrome.runtime.sendMessage({ type: 'EXTRACT_PAGE_DATA' }, (response) => {
      console.log('🔵 Response from background script:', response);
    });
  };

  const handleParagraphSelection = () => {
    console.log('🔵 Button clicked - sending ENABLE_PARAGRAPH_SELECTION message');
    chrome.runtime.sendMessage({ type: 'ENABLE_PARAGRAPH_SELECTION' }, (response) => {
      console.log('🔵 Response from ENABLE_PARAGRAPH_SELECTION script:', response);
    });
  };
  console.log(selectedParagraph);

  // Listen for messages from background script (like PROCESS_PARAGRAPH responses)
  useEffect(() => {
    const messageListener = (message: any) => {
      if (message.type === 'PROCESS_PARAGRAPH_RESPONSE') {
        console.log('🔵 Received paragraph from background:', message);
        setSelectedParagraph(message.paragraph);
      }
    };

    chrome.runtime.onMessage.addListener(messageListener);
    
    // Check for stored paragraph when popup opens
    chrome.storage.local.get(['selectedParagraph'], (result) => {
      if (result.selectedParagraph) {
        console.log('🔵 Found stored paragraph:', result.selectedParagraph);
        setSelectedParagraph(result.selectedParagraph);
        // Clear the stored paragraph after retrieving it
        chrome.storage.local.remove(['selectedParagraph']);
      }
    });
    
    return () => {
      chrome.runtime.onMessage.removeListener(messageListener);
    };
  }, []);


  return (
    <div className="popup-container">
      {!user ? (
        <form className="login-form" onSubmit={handleLogin}>
          <h2>Login</h2>
          <input
            type="email"
            name="email"
            placeholder="Email"
            value={loginInput.email}
            onChange={handleInputChange}
            required
          />
          <input
            type="password"
            name="password"
            placeholder="Password"
            value={loginInput.password}
            onChange={handleInputChange}
            required
          />
          <button type="submit" disabled={isLoading}>
            {isLoading ? 'Logging in...' : 'Login'}
          </button>
          {error && <div className="error">{error}</div>}
        </form>
      ) : (
        <div className="user-actions">
          <div className="user-info">Logged in as <b>{user.email}</b></div>
          <button onClick={handleExtract}>Extract Text & Images</button>
          <button onClick={handleParagraphSelection}>
            Select Paragraph to Replace
          </button>
          
          <button onClick={handleLogout}>Logout</button>
        </div>
      )}
    </div>
  );
}

export default App;
