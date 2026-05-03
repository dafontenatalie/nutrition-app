require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDb } = require('./db/database');
const recipesRouter = require('./routes/recipes');
const plannerRouter = require('./routes/planner');
const groceryRouter = require('./routes/grocery');
const unplannedRouter = require('./routes/unplanned');
const metricsRouter        = require('./routes/metrics');
const confirmationsRouter  = require('./routes/confirmations');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use('/api', recipesRouter);
app.use('/api', plannerRouter);
app.use('/api', groceryRouter);
app.use('/api', unplannedRouter);
app.use('/api', metricsRouter);
app.use('/api', confirmationsRouter);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(__dirname, 'client/dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
}

initDb()
  .then(() => app.listen(PORT, () => console.log(`Server running on port ${PORT}`)))
  .catch(err => { console.error('Failed to init DB:', err); process.exit(1); });
