const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());

const authRoutes = require('./routes/authRoutes');
const musicRoutes = require('./routes/musicRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/music', musicRoutes);

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to VYBE Music API!'
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'VYBE Backend is running!',
    database: mongoose.connection.readyState === 1
      ? 'Connected'
      : 'Disconnected'
  });
});

const PORT = process.env.PORT || 5001;

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('VYBE MongoDB Connected!');
    app.listen(PORT, () => {
      console.log(`VYBE Backend running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('MongoDB connection failed:', error.message);
  });
