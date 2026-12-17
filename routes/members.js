const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Member = require('../models/Member');
const { requireAdmin } = require('../middleware/auth');
const { createUploader, processUpload, safeUnlinkUpload } = require('../middleware/fileHelper');
const { parseGeneration, ensureGenerationExists } = require('./generations');

const upload = createUploader('member');

router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.gen && req.query.gen !== 'all') {
      filter.gen = String(req.query.gen).trim();
    }
    const members = await Member.find(filter).sort({ createdAt: -1 });
    res.json(members);
  } catch (e) { res.status(500).json({ error: 'Failed to fetch members' }); }
});

router.get('/stats', async (req, res) => {
  try {
    const members = await Member.find({}, 'gender gen').lean();
    let males = 0;
    let females = 0;
    for (const m of members) {
      const g = String(m.gender || '').trim().toLowerCase();
      if (g === 'male') males++;
      else if (g === 'female') females++;
    }
    res.json({ total: members.length, males, females });
  } catch (e) { res.status(500).json({ error: 'Failed to fetch member stats' }); }
});

router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid member ID' });
    }
    const member = await Member.findById(req.params.id);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    res.json(member);
  } catch (e) { res.status(500).json({ error: 'Failed to fetch member' }); }
});

function normalizeGender(val) {
  if (!val) return '';
  const v = String(val).trim().toLowerCase();
  if (v === 'male' || v === 'm') return 'Male';
  if (v === 'female' || v === 'f') return 'Female';
  return '';
}

router.post('/', requireAdmin, upload.single('photo'), async (req, res) => {
  try {
    const { name, department, section, role, bio, roll_no, gen, year, gender } = req.body;
    const parsedGen = parseGeneration(gen);
    if (!name || !department || !section || !roll_no || !parsedGen) {
      return res.status(400).json({ error: 'Name, department, section, roll_no, and a valid generation are required' });
    }
    let photo = null;
    if (req.file) {
      photo = await processUpload(req.file, 'member');
    } else if (req.body.photo_data && typeof req.body.photo_data === 'string' && req.body.photo_data.startsWith('data:image/')) {
      photo = req.body.photo_data;
    }
    const normalizedGen = await ensureGenerationExists(parsedGen.name);
    const member = new Member({
      name: String(name).trim(),
      roll_no: String(roll_no).trim(),
      department: String(department).trim(),
      section: String(section).trim(),
      gen: normalizedGen,
      gender: normalizeGender(gender),
      year: year ? String(year).trim() : '',
      role: role ? String(role).trim() : 'Member',
      bio: bio ? String(bio).trim() : '',
      photo
    });
    await member.save();
    res.status(201).json(member);
  } catch (e) {
    res.status(500).json({ error: 'Failed to save member' });
  }
});

router.put('/:id', requireAdmin, upload.single('photo'), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid member ID' });
    }
    const member = await Member.findById(req.params.id);
    if (!member) {
      return res.status(404).json({ error: 'Member not found' });
    }
    if (req.file) {
      if (member.photo) safeUnlinkUpload(member.photo);
      member.photo = await processUpload(req.file, 'member');
    } else if (req.body.photo_data && typeof req.body.photo_data === 'string' && req.body.photo_data.startsWith('data:image/')) {
      if (member.photo) safeUnlinkUpload(member.photo);
      member.photo = req.body.photo_data;
    } else if (req.body.remove_photo === 'true' || req.body.remove_photo === true) {
      if (member.photo) safeUnlinkUpload(member.photo);
      member.photo = null;
    }
    const { name, department, section, role, bio, roll_no, gen, year, gender } = req.body;
    if (name) member.name = String(name).trim();
    if (roll_no) member.roll_no = String(roll_no).trim();
    if (department) member.department = String(department).trim();
    if (section) member.section = String(section).trim();
    if (gen) {
      const parsedGen = parseGeneration(gen);
      if (parsedGen) {
        member.gen = await ensureGenerationExists(parsedGen.name);
      }
    }
    if (gender !== undefined) member.gender = normalizeGender(gender);
    if (year !== undefined) member.year = String(year).trim();
    if (role) member.role = String(role).trim();
    if (bio !== undefined) member.bio = String(bio).trim();
    await member.save();
    res.json(member);
  } catch (e) {
    res.status(500).json({ error: 'Failed to update member' });
  }
});

router.delete('/all', requireAdmin, async (req, res) => {
  try {
    const members = await Member.find({});
    for (const m of members) {
      if (m.photo) safeUnlinkUpload(m.photo);
    }
    await Member.deleteMany({});
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed to clear members' }); }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid member ID' });
    }
    const member = await Member.findById(req.params.id);
    if (!member) return res.status(404).json({ error: 'Member not found' });
    if (member.photo) safeUnlinkUpload(member.photo);
    await Member.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed to delete member' }); }
});

module.exports = router;
