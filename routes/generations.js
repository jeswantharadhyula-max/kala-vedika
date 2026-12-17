const express = require('express');
const router = express.Router();
const Generation = require('../models/Generation');
const Member = require('../models/Member');
const { requireAdmin } = require('../middleware/auth');

function parseGeneration(input) {
  if (!input) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  const numMatch = raw.match(/^(?:gen\s*)?(\d+)$/i);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    if (!Number.isFinite(num) || num < 1) return null;
    return { name: `Gen ${num}`, order: num };
  }
  return { name: raw, order: Number.MAX_SAFE_INTEGER };
}

async function ensureGenerationExists(genInput) {
  const parsed = parseGeneration(genInput);
  if (!parsed) return null;
  await Generation.updateOne(
    { name: parsed.name },
    { $setOnInsert: { name: parsed.name, order: parsed.order } },
    { upsert: true }
  );
  return parsed.name;
}

async function getAllGenerationsSorted() {
  const [savedGens, memberGens] = await Promise.all([
    Generation.find().lean(),
    Member.distinct('gen')
  ]);

  const map = new Map();
  for (const g of savedGens) {
    const parsed = parseGeneration(g.name);
    if (parsed) {
      map.set(parsed.name, { name: parsed.name, order: Number.isFinite(g.order) ? g.order : parsed.order });
    }
  }
  for (const mGen of memberGens) {
    const parsed = parseGeneration(mGen);
    if (parsed && !map.has(parsed.name)) {
      map.set(parsed.name, parsed);
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.name.localeCompare(b.name);
  });
}

router.get('/', async (req, res) => {
  try {
    const generations = await getAllGenerationsSorted();
    res.json(generations);
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch generations' });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const parsed = parseGeneration(req.body.name || req.body.gen);
    if (!parsed) {
      return res.status(400).json({ error: 'Please enter a valid generation (e.g. Gen 4 or 4)' });
    }
    const [existingDoc, existingMember] = await Promise.all([
      Generation.findOne({ name: parsed.name }),
      Member.exists({ gen: parsed.name })
    ]);
    if (existingDoc || existingMember) {
      return res.status(409).json({ error: `${parsed.name} already exists` });
    }
    const created = await Generation.create({ name: parsed.name, order: parsed.order });
    res.status(201).json(created);
  } catch (e) {
    res.status(500).json({ error: 'Failed to create generation' });
  }
});

router.delete('/:name', requireAdmin, async (req, res) => {
  try {
    const parsed = parseGeneration(req.params.name);
    if (!parsed) return res.status(400).json({ error: 'Invalid generation' });
    const count = await Member.countDocuments({ gen: parsed.name });
    if (count > 0) {
      return res.status(400).json({ error: `Cannot delete ${parsed.name} because it still has ${count} member(s)` });
    }
    await Generation.deleteOne({ name: parsed.name });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete generation' });
  }
});

module.exports = router;
module.exports.parseGeneration = parseGeneration;
module.exports.ensureGenerationExists = ensureGenerationExists;
