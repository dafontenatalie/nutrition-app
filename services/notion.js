const { Client } = require('@notionhq/client');

const DEFAULT_DATABASE_ID = 'e12624a6e60a831ca53d816c0ee8822c';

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

function select(prop) {
  if (!prop || prop.type !== 'select') return null;
  return prop.select?.name ?? null;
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

function pageToRecipe(page) {
  const p = page.properties;
  return {
    id: page.id,
    name: text(p.Name) || 'Untitled',
    type: select(p.Type)?.toLowerCase() ?? null,
    calories: number(p.Calories),
    protein: number(p.Protein),
    carbs: number(p.Carbs),
    fat: number(p.Fat),
    ingredients: text(p.Ingredients),
    tags: JSON.stringify(multiSelect(p.Tags)),
    protein_type: select(p['Protein Type']),
    nutritionist_approved: checkbox(p['Nutritionist Approved']) ? 1 : 0,
    notion_last_edited: page.last_edited_time,
  };
}

async function fetchAllRecipes() {
  const notion = createClient();
  const dbId = process.env.NOTION_DATABASE_ID || DEFAULT_DATABASE_ID;
  const recipes = [];
  let cursor;

  do {
    const response = await notion.databases.query({
      database_id: dbId,
      start_cursor: cursor,
      page_size: 100,
    });
    response.results.forEach(page => {
      if (page.object === 'page') recipes.push(pageToRecipe(page));
    });
    cursor = response.has_more ? response.next_cursor : undefined;
  } while (cursor);

  return recipes;
}

module.exports = { fetchAllRecipes };
