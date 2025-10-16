// Frontend for Node + MySQL Board
const qs = (sel)=>document.querySelector(sel);
const qsa = (sel)=>document.querySelectorAll(sel);

function escapeHTML(s){
  return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

async function jfetch(url, opts){
  const r = await fetch((window.API_BASE||'') + url, Object.assign({ headers:{'Content-Type':'application/json'} }, opts||{}));
  if (!r.ok) throw new Error('HTTP '+r.status);
  return await r.json();
}

const state = { page:1, size:10, q:'' };

async function loadList(){
  const { page, size, q } = state;
  const data = await jfetch(`/api/posts?page=${page}&size=${size}&q=${encodeURIComponent(q)}`);
  const list = qs('#list'); const pager = qs('#pager'); const empty = qs('#empty');
  list.innerHTML = ''; pager.innerHTML = '';
  if (!data.data.length){
    empty.style.display = '';
  } else {
    empty.style.display = 'none';
    data.data.forEach(p => {
      const el = document.createElement('article');
      el.className = 'post';
      el.innerHTML = `
        <h3><a href="#" data-view="${p.id}">${escapeHTML(p.title)}</a></h3>
        <div class="small">작성자: ${escapeHTML(p.author||'익명')} · <time>${new Date(p.updated_at || p.created_at).toLocaleString()}</time></div>
        <p>${escapeHTML(p.excerpt||'')}</p>
      `;
      list.appendChild(el);
    });
    // pagination
    for(let i=1;i<=data.totalPages;i++){
      const btn = document.createElement('button');
      btn.className = 'btn small' + (i===page?' active-page':'');
      btn.textContent = i;
      btn.addEventListener('click', ()=>{ state.page=i; loadList(); });
      pager.appendChild(btn);
    }
  }
  // view handler
  list.addEventListener('click', async (e)=>{
    const a = e.target.closest('[data-view]');
    if (!a) return;
    e.preventDefault();
    const id = a.getAttribute('data-view');
    const res = await jfetch(`/api/posts/${id}`);
    showViewer(res.data);
  }, { once:true });
}

function showEditor(data){
  qs('#viewer').style.display='none';
  qs('#editor').style.display='';
  qs('#editorTitle').textContent = data && data.id ? '글 수정' : '새 글 작성';
  qs('#e_id').value = data?.id || '';
  qs('#e_title').value = data?.title || '';
  qs('#e_author').value = data?.author || '';
  qs('#e_content').value = data?.content || '';
}

function showViewer(data){
  qs('#editor').style.display='none';
  qs('#viewer').style.display='';
  qs('#v_id').value = data.id;
  qs('#v_title').textContent = data.title;
  qs('#v_meta').textContent = `작성자: ${data.author||'익명'} · ${new Date(data.updated_at || data.created_at).toLocaleString()}`;
  qs('#v_content').innerHTML = data.content; // 서버에서 sanitize
}

document.addEventListener('DOMContentLoaded', ()=>{
  // init controls
  qs('#btnNew').addEventListener('click', ()=> showEditor(null));
  qs('#btnCancel').addEventListener('click', ()=> { qs('#editor').style.display='none'; });
  qs('#v_btnClose').addEventListener('click', ()=> { qs('#viewer').style.display='none'; });

  qs('#searchForm').addEventListener('submit', (e)=>{
    e.preventDefault();
    state.q = qs('#q').value.trim();
    state.size = parseInt(qs('#size').value,10) || 10;
    state.page = 1;
    loadList();
  });
  qs('#btnReset').addEventListener('click', ()=>{
    state.q=''; qs('#q').value=''; state.page=1; loadList();
  });

  qs('#v_btnEdit').addEventListener('click', async ()=>{
    const id = qs('#v_id').value;
    const res = await jfetch(`/api/posts/${id}`);
    showEditor(res.data);
  });
  qs('#v_btnDelete').addEventListener('click', async ()=>{
    const id = qs('#v_id').value;
    if (!confirm('정말 삭제할까요?')) return;
    await jfetch(`/api/posts/${id}`, { method:'DELETE' });
    qs('#viewer').style.display='none';
    loadList();
  });

  qs('#editForm').addEventListener('submit', async (e)=>{
    e.preventDefault();
    const id = qs('#e_id').value;
    const payload = {
      title: qs('#e_title').value.trim(),
      author: qs('#e_author').value.trim(),
      content: qs('#e_content').value.trim()
    };
    if (!payload.title || !payload.content){ alert('제목/내용을 입력하세요.'); return; }
    if (id){
      await jfetch(`/api/posts/${id}`, { method:'PUT', body: JSON.stringify(payload) });
    } else {
      await jfetch(`/api/posts`, { method:'POST', body: JSON.stringify(payload) });
    }
    qs('#editor').style.display='none';
    loadList();
  });

  loadList();
});
