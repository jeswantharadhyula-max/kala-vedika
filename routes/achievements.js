const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Achievement = require('../models/Achievement');
const { requireAdmin } = require('../middleware/auth');
const { createUploader, processUpload, safeUnlinkUpload } = require('../middleware/fileHelper');

const MAX_ACHIEVEMENT_PHOTOS = 6;
const upload = createUploader('achievement', { allowAudio: true });
const uploadAchievementPhotos = upload.fields([
  { name: 'photos', maxCount: MAX_ACHIEVEMENT_PHOTOS },
  { name: 'photo', maxCount: 1 },
  { name: 'audio', maxCount: 1 }
]);

function handleAchievementUpload(req, res, next) {
  uploadAchievementPhotos(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Invalid media upload' });
    }
    next();
  });
}

function getAchievementPhotoList(ach) {
  if (!ach) return [];
  if (Array.isArray(ach.photos) && ach.photos.length > 0) {
    return ach.photos.filter(Boolean).slice(0, MAX_ACHIEVEMENT_PHOTOS);
  }
  return ach.photo ? [ach.photo] : [];
}

function parseJsonStringArray(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(v => typeof v === 'string' && v.trim());
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(v => typeof v === 'string' && v.trim());
    } catch (_) {}
  }
  return [];
}

router.get('/', async (req, res) => {
  try {
    const achievements = await Achievement.find().sort({ createdAt: -1 });
    res.json(achievements);
  } catch (e) { res.status(500).json({ error: 'Failed to fetch achievements' }); }
});

router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid achievement ID' });
    }
    const achievement = await Achievement.findById(req.params.id);
    if (!achievement) return res.status(404).json({ error: 'Achievement not found' });
    res.json(achievement);
  } catch (e) { res.status(500).json({ error: 'Failed to fetch achievement' }); }
});

router.post('/', requireAdmin, handleAchievementUpload, async (req, res) => {
  try {
    const { title, description, category, date } = req.body;
    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required' });
    }

    const uploadedFiles = [
      ...((req.files && req.files.photos) ? req.files.photos : []),
      ...((req.files && req.files.photo) ? req.files.photo : [])
    ].slice(0, MAX_ACHIEVEMENT_PHOTOS);

    const photos = [];
    for (const file of uploadedFiles) {
      const saved = await processUpload(file, 'achievement');
      if (saved) photos.push(saved);
    }

    if (photos.length === 0) {
      const dataUrls = parseJsonStringArray(req.body.photos_data).filter(s => s.startsWith('data:image/'));
      for (const d of dataUrls.slice(0, MAX_ACHIEVEMENT_PHOTOS)) {
        photos.push(d);
      }
      if (photos.length === 0 && req.body.photo_data && typeof req.body.photo_data === 'string' && req.body.photo_data.startsWith('data:image/')) {
        photos.push(req.body.photo_data);
      }
    }

    let audio = null;
    let audioName = req.body.audio_name ? String(req.body.audio_name).trim() : '';
    const audioFile = req.files && req.files.audio && req.files.audio[0];
    if (audioFile) {
      audio = await processUpload(audioFile, 'achievement_audio');
      if (!audioName && audioFile.originalname) {
        audioName = audioFile.originalname.replace(/\.[^.]+$/, '');
      }
    }

    const finalPhotos = photos.slice(0, MAX_ACHIEVEMENT_PHOTOS);
    const achievement = new Achievement({
      title: String(title).trim(),
      description: String(description).trim(),
      category: category ? String(category).trim() : '',
      date: date ? String(date).trim() : '',
      photos: finalPhotos,
      photo: finalPhotos[0] || null,
      audio,
      audio_name: audio ? audioName : ''
    });
    await achievement.save();
    res.status(201).json(achievement);
  } catch (e) {
    res.status(500).json({ error: 'Failed to save achievement' });
  }
});

router.put('/:id', requireAdmin, handleAchievementUpload, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid achievement ID' });
    }
    const achievement = await Achievement.findById(req.params.id);
    if (!achievement) {
      return res.status(404).json({ error: 'Achievement not found' });
    }

    const previousPhotos = getAchievementPhotoList(achievement);
    const uploadedFiles = [
      ...((req.files && req.files.photos) ? req.files.photos : []),
      ...((req.files && req.files.photo) ? req.files.photo : [])
    ];

    let nextPhotos;
    if (req.body.remove_photo === 'true' || req.body.remove_photo === true) {
      nextPhotos = [];
    } else if (req.body.existing_photos !== undefined) {
      nextPhotos = parseJsonStringArray(req.body.existing_photos);
    } else if (uploadedFiles.length > 0 || (req.body.photo_data && typeof req.body.photo_data === 'string' && req.body.photo_data.startsWith('data:image/'))) {
      // Legacy single-photo replace behavior when existing_photos isn't sent
      nextPhotos = [];
    } else {
      nextPhotos = [...previousPhotos];
    }

    for (const file of uploadedFiles) {
      if (nextPhotos.length >= MAX_ACHIEVEMENT_PHOTOS) break;
      const saved = await processUpload(file, 'achievement');
      if (saved) nextPhotos.push(saved);
    }

    if (req.body.photo_data && typeof req.body.photo_data === 'string' && req.body.photo_data.startsWith('data:image/')) {
      if (nextPhotos.length < MAX_ACHIEVEMENT_PHOTOS) {
        nextPhotos.push(req.body.photo_data);
      }
    }

    const finalPhotos = nextPhotos.slice(0, MAX_ACHIEVEMENT_PHOTOS);
    for (const oldUrl of previousPhotos) {
      if (!finalPhotos.includes(oldUrl)) {
        safeUnlinkUpload(oldUrl);
      }
    }

    achievement.photos = finalPhotos;
    achievement.photo = finalPhotos[0] || null;

    const audioFile = req.files && req.files.audio && req.files.audio[0];
    if (audioFile) {
      if (achievement.audio) safeUnlinkUpload(achievement.audio);
      achievement.audio = await processUpload(audioFile, 'achievement_audio');
      const customName = req.body.audio_name ? String(req.body.audio_name).trim() : '';
      achievement.audio_name = customName || (audioFile.originalname ? audioFile.originalname.replace(/\.[^.]+$/, '') : 'Achievement Music');
    } else if (req.body.remove_audio === 'true' || req.body.remove_audio === true) {
      if (achievement.audio) safeUnlinkUpload(achievement.audio);
      achievement.audio = null;
      achievement.audio_name = '';
    } else if (req.body.audio_name !== undefined && achievement.audio) {
      achievement.audio_name = String(req.body.audio_name).trim();
    }

    const { title, description, category, date } = req.body;
    if (title) achievement.title = String(title).trim();
    if (description) achievement.description = String(description).trim();
    if (category !== undefined) achievement.category = String(category).trim();
    if (date !== undefined) achievement.date = String(date).trim();
    await achievement.save();
    res.json(achievement);
  } catch (e) {
    res.status(500).json({ error: 'Failed to update achievement' });
  }
});

router.delete('/all', requireAdmin, async (req, res) => {
  try {
    const achievements = await Achievement.find({});
    for (const a of achievements) {
      for (const p of getAchievementPhotoList(a)) {
        safeUnlinkUpload(p);
      }
      if (a.audio) safeUnlinkUpload(a.audio);
    }
    await Achievement.deleteMany({});
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed to clear achievements' }); }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid achievement ID' });
    }
    const achievement = await Achievement.findById(req.params.id);
    if (!achievement) return res.status(404).json({ error: 'Achievement not found' });
    for (const p of getAchievementPhotoList(achievement)) {
      safeUnlinkUpload(p);
    }
    if (achievement.audio) safeUnlinkUpload(achievement.audio);
    await Achievement.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed to delete achievement' }); }
});

module.exports = router;
