const http = require('http');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const express = require('express');
const { Server } = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const fs = require('fs');
require('dotenv').config();


// Create uploads directory if missing
if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');


const app = express();
const port = process.env.PORT || 5000;


mongoose.connect(process.env.MONGO_LINK)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));


app.use(express.json());
app.use(cors());
app.use('/uploads', express.static('uploads')); // serve uploaded files statically


const MessageSchema = new mongoose.Schema({
  user: String,
  message: String,
  date: { type: Date, default: Date.now },
  type: { type: String, default: 'text' }, // 'text', 'pdf', 'image', 'doc'
});


const UserSchema = new mongoose.Schema({
  user: { type: String, required: true, unique: true },
  password: { type: String, required: true, minlength: 6 },
});


const User = mongoose.model('User', UserSchema);
const Message = mongoose.model('Message', MessageSchema);


function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.sendStatus(401);
  jwt.verify(token, process.env.SECURE_TOKEN, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
}


// Multer setup: accept PDFs, images, docs
const allowedMimes = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
];


const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});


const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (allowedMimes.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Unsupported file type'), false);
  },
});


// Password reset route
app.post('/pass', async (req, res) => {
  try {
    const { user, password } = req.body;
    const foundUser = await User.findOne({ user });
    if (!foundUser) return res.status(404).send('No user found');
    const hashedPassword = await bcrypt.hash(password, 10);
    await User.updateOne({ user }, { $set: { password: hashedPassword } });
    res.status(200).send('Password updated');
  } catch (err) {
    console.error(err);
    res.status(500).send('Error updating password');
  }
});


// File upload route supporting PDFs, images, docs
app.post('/upload-file', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).send('No valid file uploaded');
  const user = req.body.user;
  const fileUrl = `http://localhost:${port}/uploads/${req.file.filename}`;


  let messageType = 'file';
  const mime = req.file.mimetype;


  if (mime.startsWith('image/')) messageType = 'image';
  else if (mime === 'application/pdf') messageType = 'pdf';
  else if (mime.includes('word') || mime.includes('excel')) messageType = 'doc';


  const fileMessage = new Message({
    user,
    message: fileUrl,
    type: messageType,
    date: new Date(),
  });


  try {
    await fileMessage.save();
    res.json({
      user,
      message: fileUrl,
      type: messageType,
      date: fileMessage.date,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Failed to save message');
  }
});


// Signup route
app.post('/signup', async (req, res) => {
  try {
    const { user, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({ user, password: hashedPassword });
    await newUser.save();
    res.status(201).send('User registered successfully');
  } catch (err) {
    if (err.code === 11000) res.status(409).send('Username already exists');
    else {
      console.error(err);
      res.status(500).send('Server error');
    }
  }
});


// Login route
app.post('/login', async (req, res) => {
  try {
    const { user, password } = req.body;
    const foundUser = await User.findOne({ user });
    if (foundUser && await bcrypt.compare(password, foundUser.password)) {
      const token = jwt.sign({ user: foundUser.user }, process.env.SECURE_TOKEN, { expiresIn: '1h' });
      res.json({ token });
    } else res.status(401).send('Invalid credentials');
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
});


// Protected messages route
app.get('/messages', authenticateToken, async (req, res) => {
  try {
    const messages = await Message.find().sort({ date: 1 });
    res.json(messages);
  } catch (err) {
    console.error(err);
    res.status(500).send('Error retrieving messages');
  }
});


// Socket.io setup
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: 'http://localhost:5173', methods: ['GET', 'POST'] }
});


io.on('connection', (socket) => {
  console.log('User connected:', socket.id);


  socket.on('sendMessage', async (msgData) => {
    const savedMsg = new Message({
      user: msgData.user,
      message: msgData.message,
      type: msgData.type || 'text',
      date: new Date()
    });
    await savedMsg.save();
    io.emit('receiveMessage', savedMsg);
  });


  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});


server.listen(port, () => console.log(`Server running on port ${port}`));