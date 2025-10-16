/* Node + MySQL Board v2 (Express)
 * ENV: MYSQL_URL=mysql://user:pass@host:3306/dbname
 */
require('dotenv').config();
const express = require('express');
const path = require('path');
const { body, param, query, validationResult } = require('express-validator');
const sanitizeHtml = require('sanitize-html');
const mysql = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.MYSQL_URL) {
  console.error('❌ Missing MYSQL_URL in .env');
  process.exit(1);
}

let pool;
(async () => {
  pool = await mysql.createPool(process.env.MYSQL_URL + '?connectionLimit=10&charset=utf8mb4');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS posts(
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      content MEDIUMTEXT NOT NULL,
      author VARCHAR(100) DEFAULT '익명',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NULL DEFAULT NULL,
      INDEX(title)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  const [[{c}]] = await pool.query('SELECT COUNT(*) c FROM posts');
  if (c === 0){
    await pool.query('INSERT INTO posts (title, content, author) VALUES (?,?,?),(?,?,?)',
      ['환영합니다', 'Node + MySQL 게시판입니다.', '관리자',
       '두 번째 글', '검색/페이지/수정/삭제를 테스트해 보세요.', '관리자']);
  }
})().catch(e => { console.error(e); process.exit(1); });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use((req,res,next)=>{ res.setHeader('X-Content-Type-Options','nosniff'); next(); });

function validate(req,res){ const errors = validationResult(req); if(!errors.isEmpty()) return res.status(400).json({ok:false, errors:errors.array()}); }

// sanitize helper
const cleanHTML = (html)=> sanitizeHtml(html, {
  allowedTags:['b','i','em','strong','u','br','p','ul','ol','li','code','pre','blockquote','span'],
  allowedAttributes:{'span':['style']},
  allowedStyles:{'span':{'color':[/.*/], 'background-color':[/.*/]}}
});

// list
app.get('/api/posts', [ query('page').optional().isInt({min:1}), query('size').optional().isInt({min:1,max:100}), query('q').optional().isString() ], async (req,res)=>{
  const err = validate(req,res); if (err) return;
  const page = parseInt(req.query.page||'1',10);
  const size = parseInt(req.query.size||'10',10);
  const q = (req.query.q||'').trim();
  const where = q ? 'WHERE title LIKE ? OR content LIKE ?' : '';
  const args = q ? [`%${q}%`, `%${q}%`] : [];
  try{
    const [[{cnt}]] = await pool.query(`SELECT COUNT(*) cnt FROM posts ${where}`, args);
    const [rows] = await pool.query(
      `SELECT id,title,author,created_at,updated_at,LEFT(content, 300) excerpt
       FROM posts ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
      q ? [...args, size, (page-1)*size] : [size, (page-1)*size]
    );
    res.json({ ok:true, data:rows, page, size, total:cnt, totalPages:Math.ceil(cnt/size) });
  }catch(e){ console.error(e); res.status(500).json({ok:false, error:'DB_SELECT_FAILED'}); }
});

// get
app.get('/api/posts/:id', [ param('id').isInt({min:1}) ], async (req,res)=>{
  const err = validate(req,res); if (err) return;
  try{
    const [rows] = await pool.query('SELECT * FROM posts WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ok:false, error:'NOT_FOUND'});
    res.json({ok:true, data:rows[0]});
  }catch(e){ console.error(e); res.status(500).json({ok:false, error:'DB_SELECT_FAILED'}); }
});

// create
app.post('/api/posts', [ body('title').isString().isLength({min:1,max:200}), body('content').isString().isLength({min:1}), body('author').optional().isString().isLength({max:100}) ], async (req,res)=>{
  const err = validate(req,res); if (err) return;
  const { title, content, author } = req.body;
  try{
    const clean = cleanHTML(content);
    const [r] = await pool.query('INSERT INTO posts (title,content,author) VALUES (?,?,?)', [title, clean, author||'익명']);
    res.json({ok:true, id:r.insertId});
  }catch(e){ console.error(e); res.status(500).json({ok:false, error:'DB_INSERT_FAILED'}); }
});

// update
app.put('/api/posts/:id', [ param('id').isInt({min:1}), body('title').optional().isString().isLength({min:1,max:200}), body('content').optional().isString().isLength({min:1}), body('author').optional().isString().isLength({max:100}) ], async (req,res)=>{
  const err = validate(req,res); if (err) return;
  const fields=[]; const args=[];
  if (req.body.title){ fields.push('title=?'); args.push(req.body.title); }
  if (req.body.content){ fields.push('content=?'); args.push(cleanHTML(req.body.content)); }
  if (req.body.author){ fields.push('author=?'); args.push(req.body.author); }
  fields.push('updated_at=CURRENT_TIMESTAMP'); args.push(req.params.id);
  try{
    const [r] = await pool.query(`UPDATE posts SET ${fields.join(', ')} WHERE id=?`, args);
    if (r.affectedRows===0) return res.status(404).json({ok:false, error:'NOT_FOUND'});
    res.json({ok:true});
  }catch(e){ console.error(e); res.status(500).json({ok:false, error:'DB_UPDATE_FAILED'}); }
});

// delete
app.delete('/api/posts/:id', [ param('id').isInt({min:1}) ], async (req,res)=>{
  const err = validate(req,res); if (err) return;
  try{
    const [r] = await pool.query('DELETE FROM posts WHERE id=?', [req.params.id]);
    if (r.affectedRows===0) return res.status(404).json({ok:false, error:'NOT_FOUND'});
    res.json({ok:true});
  }catch(e){ console.error(e); res.status(500).json({ok:false, error:'DB_DELETE_FAILED'}); }
});

// fallback
app.get('*', (req,res)=> res.sendFile(path.join(__dirname,'public','index.html')));

app.listen(PORT, ()=> console.log(`✅ http://localhost:${PORT}`));
