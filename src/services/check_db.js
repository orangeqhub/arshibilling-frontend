const path = require("path");
const backendPath = "c:/BACKEND CODE/Arshi Billing-backend/backend";
const { Pool } = require(path.join(backendPath, "node_modules/pg"));
require(path.join(backendPath, "node_modules/dotenv")).config({ path: path.join(backendPath, ".env") });

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

async function main() {
  try {
    console.log("Connecting to database with config:", {
      host: process.env.DB_HOST,
      port: process.env.DB_PORT || 5432,
      user: process.env.DB_USER,
      database: process.env.DB_NAME,
    });

    const res = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
    `);
    
    console.log("Tables in database:", res.rows.map(r => r.table_name));

    for (const row of res.rows) {
      const columns = await pool.query(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1
      `, [row.table_name]);
      console.log(`\nTable: ${row.table_name}`);
      console.table(columns.rows);
    }
  } catch (err) {
    console.error("Error inspecting database:", err);
  } finally {
    await pool.end();
  }
}

main();
