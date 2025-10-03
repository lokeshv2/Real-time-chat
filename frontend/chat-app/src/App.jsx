import { useState, useEffect,useRef } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import './App.css';

const socket = io('http://localhost:5000');

function User({ user, setUser, password, setPassword }) {
  const navigate = useNavigate();

  const handleSubmit = async e => {
    e.preventDefault();
    const response = await fetch('http://localhost:5000/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user, password }),
    });
    if (response.status === 201) {
      localStorage.setItem('user', user);
      alert('User registered');
      navigate('/messages', { state: { user } });
      setUser('');
      setPassword('');
    } else {
      const err = await response.text();
      alert(err);
    }
  };

  return (
    <div className="container">
      <h2>Register</h2>
      <form className="form" onSubmit={handleSubmit}>
        <input
          className="input"
          placeholder="Username"
          value={user}
          onChange={e => setUser(e.target.value)}
          required
        />
        <input
          type="password"
          className="input"
          placeholder="Password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
        />
        <button className="btn" type="submit">Submit</button>
      </form>
      <div className="login-section">
        <span>Already a user?</span>
        <button className="btn-link" onClick={() => navigate('/login')}>Login</button>
      </div>
    </div>
  );
}

function Pass({ user, setUser, password, setPassword }) {
  const navigate = useNavigate();

  const handleSubmit = async e => {
    e.preventDefault();
    const response = await fetch('http://localhost:5000/pass', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user, password }),
    });
    if (response.status === 200) {
      alert('Password updated successfully');
      navigate('/login', { state: { user } });
      setUser('');
      setPassword('');
    } else if (response.status === 404) {
      alert("User doesn't exist");
    } else {
      const err = await response.text();
      alert('Error: ' + err);
    }
  };

  return (
    <div className="container">
      <h2>Reset Password</h2>
      <form className="form" onSubmit={handleSubmit}>
        <input
          className="input"
          placeholder="Username"
          value={user}
          onChange={e => setUser(e.target.value)}
          required
        />
        <input
          type="password"
          className="input"
          placeholder="New Password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
        />
        <button className="btn" type="submit">Submit</button>
      </form>
    </div>
  );
}

function Login({ user, setUser, password, setPassword }) {
  const navigate = useNavigate();

  const handleSubmit = async e => {
    e.preventDefault();
    const response = await fetch('http://localhost:5000/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user, password }),
    });
    if (response.ok) {
      const data = await response.json();
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', user);
      alert('Valid user');
      setUser('');
      setPassword('');
      navigate('/messages', { state: { user } });
    } else {
      const err = await response.text();
      alert(err);
    }
  };

  return (
    <div className="container">
      <h2>Login</h2>
      <form className="form" onSubmit={handleSubmit}>
        <input
          className="input"
          placeholder="Username"
          value={user}
          onChange={e => setUser(e.target.value)}
          required
        />
        <input
          type="password"
          className="input"
          placeholder="Password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
        />
        <button className="btn" type="submit">Submit</button>
      </form>
      <button className="btn-link" onClick={() => navigate('/pass')}>Forgot password</button>
    </div>
  );
}

function Chat({ user }) {
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [file, setFile] = useState(null);

  const messagesEndRef = useRef(null);

  // Scroll to the bottom of messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Listen to new socket messages
  useEffect(() => {
    const handler = msg => {
      setMessages(prev => [...prev, msg]);
      scrollToBottom();
    };
    socket.on('receiveMessage', handler);
    return () => {
      socket.off('receiveMessage', handler);
    };
  }, []);

  // Fetch initial messages from backend and scroll
  useEffect(() => {
    const fetchMessages = async () => {
      try {
        const res = await fetch('http://localhost:5000/messages', {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
        });
        if (res.ok) {
          const data = await res.json();
          setMessages(data);
          scrollToBottom();
        }
      } catch (error) {
        console.error('Error fetching messages:', error);
      }
    };
    fetchMessages();
  }, []);

  const handleFileChange = e => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;
    setFile(selectedFile);
  };

  const sendMessage = () => {
    if (!message.trim()) return;
    socket.emit('sendMessage', { user, message, type: 'text' });
    setMessage('');
  };

  const sendFile = async () => {
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('user', user);

    try {
      const response = await fetch('http://localhost:5000/upload-file', {
        method: 'POST',
        body: formData,
      });
      if (response.ok) {
        const msgData = await response.json();
        socket.emit('sendMessage', msgData);
        setFile(null);
      } else {
        alert('Failed to upload file');
      }
    } catch (error) {
      alert('Error uploading file');
      console.error(error);
    }
  };

  return (
    <div className="chat-container">
      <h2>Welcome, {user}</h2>
      <div className="chat-messages" style={{ overflowY: 'auto', maxHeight: '70vh' }}>
        {messages.map((m, idx) => {
          const isUser = m.user === user;
          switch (m.type) {
            case 'pdf':
              return (
                <div key={idx} className={`chat-message ${isUser ? 'user-message' : 'other-message'}`}>
                  <b>{m.user}:</b>{' '}
                  <a href={m.message} target="_blank" rel="noopener noreferrer" className="pdf-link">
                    📄 View PDF
                  </a>
                </div>
              );
            case 'image':
              return (
                <div key={idx} className={`chat-message ${isUser ? 'user-message' : 'other-message'}`}>
                  <b>{m.user}:</b>
                  <br />
                  <img src={m.message} alt="Shared content" className="chat-image" />
                </div>
              );
            case 'doc':
              return (
                <div key={idx} className={`chat-message ${isUser ? 'user-message' : 'other-message'}`}>
                  <b>{m.user}:</b>{' '}
                  <a href={m.message} target="_blank" rel="noopener noreferrer" className="doc-link">
                    📄 Open Document
                  </a>
                </div>
              );
            default:
              return (
                <div key={idx} className={`chat-message ${isUser ? 'user-message' : 'other-message'}`}>
                  <b>{m.user}:</b> {m.message}
                </div>
              );
          }
        })}
        <div ref={messagesEndRef} />
      </div>
      <div className="chat-input-area">
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.gif,.doc,.docx,.xls,.xlsx"
          onChange={handleFileChange}
        />
        <button onClick={sendFile} disabled={!file} className="btn">Send File</button>
        <input
          className="chat-input"
          value={message}
          onChange={e => setMessage(e.target.value)}
          placeholder="Type your message"
        />
        <button onClick={sendMessage} className="btn">Send</button>
      </div>
    </div>
  );
}

function Messages() {
  const location = useLocation();
  const savedUser = localStorage.getItem('user');
  const { user } = location.state || { user: savedUser || 'Guest' };

  return <Chat user={user} />;
}

function App() {
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');

  return (
    <Routes>
      <Route path="/" element={<User user={user} setUser={setUser} password={password} setPassword={setPassword} />} />
      <Route path="/messages" element={<Messages />} />
      <Route path="/login" element={<Login user={user} setUser={setUser} password={password} setPassword={setPassword} />} />
      <Route path="/pass" element={<Pass user={user} setUser={setUser} password={password} setPassword={setPassword} />} />
    </Routes>
  );
}

export default App;
