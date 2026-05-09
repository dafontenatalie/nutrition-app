const { Client } = require('@notionhq/client');

const DEFAULT_DATABASE_ID = '7bc624a6-e60a-82eb-bf72-012f6906727a';

// Maps Notion Type values → our slot names
const TYPE_MAP = {
  breakfast:   'breakfast',
  lunch:       'lunch',
  dinner:      'dinner',
  snack:       'snack',
  dessert:     'dessert',
  'main course': 'dinner',
  appetizer:   'snack',
  'side dish':  'snack',
};

function createClient() {
  const apiKey = process.env.NOTION_API_KEY;
  if (!apiKey) throw new Error('NOTION_API_KEY is not set');
  return new Client({ auth: apiKey });
}

function text(prop) {
  if (!prop) return null;
  if (prop.type === 'title') return prop.title.map(t => t.plain_text).join('') || null;
  if (prop.type === 'rich_text') return prop.rich_text.map(t => t.plain_text).join('') || null;
  return null;
}

function multiSelectFirst(prop) {
  if (!prop || prop.type !== 'multi_select') return null;
  const val = prop.multi_select?.[0]?.name;
  if (!val) return null;
  return TYPE_MAP[val.toLowerCase()] ?? val.toLowerCase();
}

function number(prop) {
  if (!prop || prop.type !== 'number') return null;
  return prop.number ?? null;
}

function multiSelect(prop) {
  if (!prop || prop.type !== 'multi_select') return [];
  return prop.multi_select.map(t => t.name);
}

function checkbox(prop) {
  if (!prop || prop.type !== 'checkbox') return false;
  return prop.checkbox ?? false;
}

const PROTEIN_KEYWORDS = [
  { type: 'Chicken',  words: ['chicken', 'pollo'] },
  { type: 'Fish',     words: ['salmon', 'dourada', 'dorada', 'trucha', 'trout', 'cod', 'tuna', 'tilapia', 'sea bass', 'seabass', 'halibut', 'sardine', 'anchovy', 'mackerel', 'hake', 'merluza'] },
  { type: 'Shrimp',   words: ['shrimp', 'prawn', 'gambas'] },
  { type: 'Beef',     words: ['beef', 'steak', 'veal', 'ternera'] },
  { type: 'Pork',     words: ['pork', 'cerdo', 'bacon', 'ham', 'jamón', 'jamon'] },
  { type: 'Turkey',   words: ['turkey', 'pavo'] },
  { type: 'Eggs',     words: ['egg', 'eggs', 'omelette', 'omelet', 'frittata', 'quiche'] },
  { type: 'Tofu',     words: ['tofu', 'tempeh'] },
  { type: 'Legumes',  words: ['lentil', 'chickpea', 'bean', 'beans', 'lentils', 'hummus'] },
];

function deriveProteinType(name) {
  if (!name) return null;
  const lower = name.toLowerCase();
  for (const { type, words } of PROTEIN_KEYWORDS) {
    if (words.some(w => lower.includes(w))) return type;
  }
  return null;
}

function select(prop) {
  if (!prop || prop.type !== 'select') return null;
  return prop.select?.name ?? null;
}

function pageToRecipe(page, description = null) {
  const p = page.properties;
  const name = text(p.Name) || 'Untitled';
  return {
    id: page.id,
    name,
    type: multiSelectFirst(p.Type),
    calories: number(p.Calories),
    protein: number(p.Protein),
    carbs: number(p.Carbs),
    fat: number(p.Fat),
    ingredients: null,
    tags: JSON.stringify(multiSelect(p.Tags)),
    protein_type: select(p['Protein Type']) ?? deriveProteinType(name),
    nutritionist_approved: 1,
    notion_url: page.url ?? null,
    description,
    notion_last_edited: page.last_edited_time,
  };
}

async function fetchPageDescription(notion, pageId) {
  try {
    const resp = await notion.blocks.children.list({ block_id: pageId, page_size: 100 });
    return resp.results
      .map(block => {
        const rt = block[block.type]?.rich_text;
        return rt ? rt.map(t => t.plain_text).join('') : '';
      })
      .filter(Boolean)
      .join('\n') || null;
  } catch {
    return null;
  }
}

async function fetchAllRecipes() {
  const notion = createClient();
  const dbId = process.env.NOTION_DATABASE_ID || DEFAULT_DATABASE_ID;
  const pages = [];
  let cursor;

  do {
    const response = await notion.databases.query({
      database_id: dbId,
      start_cursor: cursor,
      page_size: 100,
    });
    response.results.forEach(page => {
      if (page.object === 'page') pages.push(page);
    });
    cursor = response.has_more ? response.next_cursor : undefined;
  } while (cursor);

  // Fetch page body content in parallel
  const descriptions = await Promise.all(
    pages.map(page => fetchPageDescription(notion, page.id))
  );

  return pages.map((page, i) => pageToRecipe(page, descriptions[i]));
}

module.exports = { fetchAllRecipes };
