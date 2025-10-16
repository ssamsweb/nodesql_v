# Node + MySQL 게시판 v2 (설명 페이지 포함)

## 실행
```bash
npm install
cp .env.example .env
# .env에서 MYSQL_URL 수정
npm start
# → http://localhost:3000
```

## API
- GET /api/posts?page=1&size=10&q=검색어
- GET /api/posts/:id
- POST /api/posts
- PUT /api/posts/:id
- DELETE /api/posts/:id
