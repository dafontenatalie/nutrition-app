require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDb } = require('./db/database');
const recipesRouter = require('./routes/recipes');
const plannerRouter = require('./routes/planner');
const groceryRouter = require('./routes/grocery');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use('/api', recipesRouter);
app.use('/api', plannerRouter);
app.use('/api', groceryRouter);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(__dirname, '../client/dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
}

initDb();
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
