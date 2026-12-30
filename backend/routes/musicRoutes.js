const express = require('express');
const router = express.Router();
const { createReadStream } = require('fs');
const { stat } = require('fs/promises');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const musicLibrary = require('../../frontend/src/data/musicLibrary.json');

const allowedTracks = {
  1: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
  2: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
  3: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
  4: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3'
};
const libraryAudioDirectory = path.resolve(__dirname, '../../frontend/public/music');
const libraryAudioFiles = new Map(musicLibrary.map(track => [
  String(track.id),
  path.join(libraryAudioDirectory, path.basename(track.url))
]));

router.get('/download/:id', async (req, res) => {
  const localAudioPath = libraryAudioFiles.get(req.params.id);
  if (localAudioPath) {
    try {
      const fileInfo = await stat(localAudioPath);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Disposition', `attachment; filename="vybe-track-${req.params.id}.wav"`);
      res.setHeader('Content-Length', fileInfo.size);
      await pipeline(createReadStream(localAudioPath), res);
    } catch (error) {
      console.error('Local music download error:', error.message);
      if (res.headersSent) {
        res.destroy(error);
      } else {
        res.status(error.code === 'ENOENT' ? 503 : 500).json({
          success: false,
          message: error.code === 'ENOENT' ? 'Audio file temporarily unavailable' : 'Could not download audio'
        });
      }
    }
    return;
  }

  const url = allowedTracks[req.params.id];

  if (!url) {
    return res.status(404).json({ success: false, message: 'Track not found' });
  }

  try {
    const response = await fetch(url);

    if (!response.ok || !response.body) {
      return res.status(502).json({ success: false, message: 'Audio source unavailable' });
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', `attachment; filename="vybe-track-${req.params.id}.mp3"`);
    const contentLength = response.headers.get('content-length');
    if (contentLength && /^\d+$/.test(contentLength)) {
      res.setHeader('Content-Length', contentLength);
    }

    await pipeline(Readable.fromWeb(response.body), res);
  } catch (error) {
    console.error('Music download error:', error.message);
    if (res.headersSent) {
      res.destroy(error);
    } else {
      res.status(502).json({ success: false, message: 'Could not download audio' });
    }
  }
});

module.exports = router;
