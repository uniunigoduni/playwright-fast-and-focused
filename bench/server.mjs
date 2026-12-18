import http from 'node:http';

const PORT = Number(process.env.BENCH_PORT || 18765);

function navHtml() {
  const links = Array.from({ length: 24 }, (_, i) =>
    `<a href="/noop-${i + 1}" class="nav-item">Category ${i + 1}</a>`
  ).join('');
  return `<header><div class="brand">MegaPortal Demo</div><nav aria-label="Main Navigation">
    <a href="/shop">Shop</a><a href="/apply">Apply</a><a href="/dashboard">Dashboard</a><a href="/article">Article</a>
    ${links}
  </nav></header>`;
}

function sidebarHtml() {
  const links = Array.from({ length: 28 }, (_, i) =>
    `<li><a href="/side-${i + 1}">Trending Topic #${i + 1} - Weekly Digest & Updates</a></li>`
  ).join('');
  return `<aside aria-label="Sidebar"><h3>Popular Links</h3><ul>${links}</ul></aside>`;
}

function footerHtml() {
  const links = Array.from({ length: 36 }, (_, i) =>
    `<a href="/legal-${i + 1}">Policy Document ${i + 1}</a>`
  ).join(' | ');
  return `<footer><p>© 2026 MegaPortal Benchmark Corp. All rights reserved.</p><div>${links}</div></footer>`;
}

function layout(title, body, script = '') {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
  <style>
    body{font-family:sans-serif;margin:0;padding:16px}
    header,footer{background:#f4f4f4;padding:12px;margin-bottom:16px}
    nav a,footer a{margin-right:8px;font-size:12px}
    .grid{display:grid;grid-template-columns:220px 1fr;gap:16px}
    .card{border:1px solid #ddd;padding:10px;margin:8px 0}
    .hidden{display:none !important}
    .banner{background:#fff3cd;border:1px solid #ffeeba;padding:10px;margin-bottom:12px}
    .modal-bg{position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center}
    .modal{background:#fff;padding:20px;border-radius:8px;min-width:300px}
    table{border-collapse:collapse;width:100%} td,th{border:1px solid #ccc;padding:6px;text-align:left}
  </style></head><body>
  ${navHtml()}
  <div class="grid">${sidebarHtml()}<main>${body}</main></div>
  ${footerHtml()}
  <script>${script}</script></body></html>`;
}

// Deterministic catalog for T1
const PRODUCTS = [
  { id: 'p01', name: 'Studio Monitor X1', cat: 'Audio', price: 24000, rating: 4.9, sku: 'AUD-9901', stock: 12 },
  { id: 'p02', name: 'Acoustic DAC Mini', cat: 'Audio', price: 12800, rating: 4.8, sku: 'AUD-4429', stock: 7 },
  { id: 'p03', name: 'USB Mic Pro', cat: 'Audio', price: 14500, rating: 4.6, sku: 'AUD-3102', stock: 19 },
  { id: 'p04', name: 'Budget Earbuds', cat: 'Audio', price: 3200, rating: 4.1, sku: 'AUD-1104', stock: 55 },
  { id: 'p05', name: 'Reference Headphones', cat: 'Audio', price: 18900, rating: 4.9, sku: 'AUD-8812', stock: 4 },
  { id: 'p06', name: 'Compact Preamp', cat: 'Audio', price: 9800, rating: 4.4, sku: 'AUD-2290', stock: 23 },
];
for (let i = 7; i <= 40; i++) {
  const cats = ['Display', 'Keyboard', 'Storage', 'Network', 'Cable'];
  PRODUCTS.push({
    id: `p${String(i).padStart(2, '0')}`,
    name: `Hardware Item #${i}`,
    cat: cats[i % cats.length],
    price: 2000 + ((i * 1373) % 25000),
    rating: Number((3.5 + ((i * 7) % 15) / 10).toFixed(1)),
    sku: `HW-${1000 + i}`,
    stock: (i * 3) % 30 + 1
  });
}

// Deterministic tickets for T3 (75 rows)
const TICKETS = Array.from({ length: 75 }, (_, idx) => {
  const id = idx + 1;
  if (id === 47) {
    return { id: 'TK-047', project: 'Project Orion', status: 'Urgent', owner: 'K. Sato', token: 'ORION-7742-DELTA' };
  }
  if (id === 19) {
    return { id: 'TK-019', project: 'Project Orion', status: 'Closed', owner: 'M. Ito', token: 'WRONG-CLOSED-019' };
  }
  const projects = ['Project Vega', 'Project Lyra', 'Project Altair', 'Project Cygnus', 'Project Draco'];
  const statuses = ['Open', 'Urgent', 'Closed', 'Pending'];
  return {
    id: `TK-${String(id).padStart(3, '0')}`,
    project: projects[idx % projects.length],
    status: statuses[idx % statuses.length],
    owner: `Member ${id}`,
    token: `TKN-${1000 + id}`
  };
});

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const p = url.pathname;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  if (p === '/shop') {
    const body = `
      <h1>Hardware Store</h1>
      <div class="filters">
        <label>Category: <select id="cat"><option value="All">All</option><option value="Audio">Audio</option><option value="Display">Display</option><option value="Keyboard">Keyboard</option><option value="Storage">Storage</option><option value="Network">Network</option><option value="Cable">Cable</option></select></label>
        <label>Max Price: <input id="maxPrice" type="number" placeholder="e.g. 15000"></label>
        <label>Sort: <select id="sort"><option value="default">Default</option><option value="rating_desc">Rating: High to Low</option><option value="price_asc">Price: Low to High</option></select></label>
        <button id="applyFilter">Apply Filters</button>
      </div>
      <div id="results"></div>`;
    const script = `
      const PRODUCTS = ${JSON.stringify(PRODUCTS)};
      function render() {
        const cat = document.getElementById('cat').value;
        const maxP = Number(document.getElementById('maxPrice').value || Infinity);
        const sort = document.getElementById('sort').value;
        let list = PRODUCTS.filter(x => (cat === 'All' || x.cat === cat) && x.price <= maxP);
        if (sort === 'rating_desc') list.sort((a,b) => b.rating - a.rating);
        if (sort === 'price_asc') list.sort((a,b) => a.price - b.price);
        document.getElementById('results').innerHTML = list.map(x =>
          '<div class="card"><h3>' + x.name + '</h3><p>Category: ' + x.cat + ' | Price: ¥' + x.price + ' | Rating: ' + x.rating + '</p><a href="/product/' + x.id + '">View Details</a></div>'
        ).join('');
      }
      document.getElementById('applyFilter').addEventListener('click', render);
      render();`;
    return res.end(layout('Shop - MegaPortal', body, script));
  }

  if (p.startsWith('/product/')) {
    const id = p.split('/')[2];
    const item = PRODUCTS.find(x => x.id === id);
    if (!item) { res.statusCode = 404; return res.end('Not found'); }
    const body = `<h1>${item.name}</h1>
      <p>Category: ${item.cat}</p>
      <p>Price: ¥${item.price}</p>
      <p>Rating: ${item.rating} / 5.0</p>
      <p><strong>SKU:</strong> <span id="sku">${item.sku}</span></p>
      <p><strong>Stock:</strong> <span id="stock">${item.stock}</span></p>
      <a href="/shop">Back to Shop</a>`;
    return res.end(layout(`${item.name} - MegaPortal`, body));
  }

  if (p === '/apply') {
    const body = `
      <div id="cookieBanner" class="banner">
        We use cookies to improve your experience. <button id="acceptCookies">Accept All Cookies</button>
      </div>
      <h1>Workspace Application Form</h1>
      <form id="appForm">
        <div><label>Full Name: <input id="fullName" name="fullName" type="text" required></label></div>
        <div><label>Role: <select id="role"><option value="">-- Select --</option><option value="Designer">Designer</option><option value="Engineer">Engineer</option><option value="Manager">Manager</option></select></label></div>
        <div><label>Plan: <select id="plan"><option value="Starter">Starter</option><option value="Pro">Pro</option><option value="Enterprise">Enterprise</option></select></label></div>
        <div><label><input id="terms" type="checkbox"> Agree to terms</label></div>
        <button type="submit" id="submitBtn">Submit Application</button>
      </form>
      <div id="errMsg" style="color:red"></div>
      <div id="confirmModal" class="modal-bg hidden">
        <div class="modal">
          <h2>Confirm Submission</h2>
          <p id="summaryText"></p>
          <button id="cancelModal">Cancel</button>
          <button id="confirmSubmit">Confirm &amp; Finalize</button>
        </div>
      </div>
      <div id="doneBox" class="hidden">
        <h2>Application Confirmed</h2>
        <p>CONFIRMATION_CODE: <strong id="confCode"></strong></p>
      </div>`;
    const script = `
      document.getElementById('acceptCookies').addEventListener('click', () => {
        document.getElementById('cookieBanner').classList.add('hidden');
      });
      document.getElementById('appForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('fullName').value.trim();
        const role = document.getElementById('role').value;
        const plan = document.getElementById('plan').value;
        const terms = document.getElementById('terms').checked;
        if (!name || !role || !terms) {
          document.getElementById('errMsg').textContent = 'Please complete all required fields and agree to terms.';
          return;
        }
        document.getElementById('errMsg').textContent = '';
        document.getElementById('summaryText').textContent = name + ' / ' + role + ' / ' + plan;
        document.getElementById('confirmModal').classList.remove('hidden');
      });
      document.getElementById('cancelModal').addEventListener('click', () => {
        document.getElementById('confirmModal').classList.add('hidden');
      });
      document.getElementById('confirmSubmit').addEventListener('click', () => {
        const name = document.getElementById('fullName').value.trim();
        const role = document.getElementById('role').value;
        const plan = document.getElementById('plan').value;
        document.getElementById('confirmModal').classList.add('hidden');
        document.getElementById('appForm').classList.add('hidden');
        document.getElementById('doneBox').classList.remove('hidden');
        const ok = (name === 'Taro Yamada' && role === 'Engineer' && plan === 'Pro');
        document.getElementById('confCode').textContent = ok ? 'CONF-PRO-8831-OK' : 'CONF-MISMATCH';
      });`;
    return res.end(layout('Apply - MegaPortal', body, script));
  }

  if (p === '/dashboard') {
    const body = `
      <h1>Operations Ticket Dashboard</h1>
      <div>
        <label>Search: <input id="q" type="text" placeholder="Project or ID"></label>
        <label>Status: <select id="st"><option value="All">All</option><option value="Open">Open</option><option value="Urgent">Urgent</option><option value="Pending">Pending</option><option value="Closed">Closed</option></select></label>
        <button id="btnSearch">Search</button>
      </div>
      <table><thead><tr><th>ID</th><th>Project</th><th>Status</th><th>Owner</th><th>Action</th></tr></thead><tbody id="tbody"></tbody></table>
      <div id="pager">
        <button id="prevPage">Prev</button> <span id="pageInfo"></span> <button id="nextPage">Next</button>
      </div>
      <div id="ticketDetail" class="card hidden">
        <h2 id="dtTitle"></h2>
        <p id="dtMeta"></p>
        <p>APPROVAL_TOKEN: <strong id="dtToken"></strong></p>
      </div>`;
    const script = `
      const TICKETS = ${JSON.stringify(TICKETS)};
      let page = 1;
      const perPage = 15;
      function filtered() {
        const q = document.getElementById('q').value.trim().toLowerCase();
        const st = document.getElementById('st').value;
        return TICKETS.filter(t =>
          (st === 'All' || t.status === st) &&
          (!q || t.project.toLowerCase().includes(q) || t.id.toLowerCase().includes(q))
        );
      }
      function render() {
        const list = filtered();
        const totalPages = Math.max(1, Math.ceil(list.length / perPage));
        if (page > totalPages) page = totalPages;
        const slice = list.slice((page - 1) * perPage, page * perPage);
        document.getElementById('tbody').innerHTML = slice.map(t =>
          '<tr><td>' + t.id + '</td><td>' + t.project + '</td><td>' + t.status + '</td><td>' + t.owner + '</td><td><button data-id="' + t.id + '" class="open-btn">Inspect</button></td></tr>'
        ).join('');
        document.getElementById('pageInfo').textContent = 'Page ' + page + ' of ' + totalPages + ' (' + list.length + ' items)';
        document.querySelectorAll('.open-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const t = TICKETS.find(x => x.id === btn.dataset.id);
            document.getElementById('dtTitle').textContent = t.id + ' - ' + t.project;
            document.getElementById('dtMeta').textContent = 'Status: ' + t.status + ' | Owner: ' + t.owner;
            document.getElementById('dtToken').textContent = t.token;
            document.getElementById('ticketDetail').classList.remove('hidden');
          });
        });
      }
      document.getElementById('btnSearch').addEventListener('click', () => { page = 1; render(); });
      document.getElementById('prevPage').addEventListener('click', () => { if (page > 1) { page--; render(); } });
      document.getElementById('nextPage').addEventListener('click', () => { page++; render(); });
      render();`;
    return res.end(layout('Dashboard - MegaPortal', body, script));
  }

  if (p === '/article') {
    const filler = (n) => `<p>Section paragraph ${n}: Modern distributed edge systems balance throughput, memory footprint, tail latency, and serialization overhead across heterogeneous workloads. Engineers routinely evaluate batching intervals, queue depths, and connection pooling strategies before deploying updates to production clusters.</p>`;
    const body = `
      <article>
        <h1>2026 Edge Runtime Performance Report</h1>
        <p>Published: 2026-12-01 | Author: Systems Lab</p>
        <h2>1. Executive Overview</h2>${Array.from({length: 6}, (_,i)=>filler(i+1)).join('')}
        <h2>2. Methodology</h2>${Array.from({length: 6}, (_,i)=>filler(i+7)).join('')}
        <h2>3. Workload Profiles</h2>${Array.from({length: 6}, (_,i)=>filler(i+13)).join('')}
        <h2>4. Latency Benchmarks</h2>
        <p>The table below summarizes measured latency across all three execution modes under sustained load.</p>
        <table>
          <thead><tr><th>Mode</th><th>Latency (p50)</th><th>Latency (p95)</th><th>Latency (p99)</th><th>Memory</th></tr></thead>
          <tbody>
            <tr><td>Mode-A</td><td>4.2 ms</td><td>11.8 ms</td><td>24.5 ms</td><td>48 MB</td></tr>
            <tr><td>Mode-B</td><td>3.1 ms</td><td>8.9 ms</td><td>19.2 ms</td><td>64 MB</td></tr>
            <tr><td>Mode-C</td><td>1.8 ms</td><td>4.7 ms</td><td>13.4 ms</td><td>52 MB</td></tr>
          </tbody>
        </table>
        <h2>5. Conclusion</h2>${Array.from({length: 5}, (_,i)=>filler(i+19)).join('')}
      </article>`;
    return res.end(layout('Article - MegaPortal', body));
  }

  res.end(layout('Home - MegaPortal', '<h1>MegaPortal Home</h1><p>Choose a section from navigation.</p>'));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`BENCH_SERVER_READY http://127.0.0.1:${PORT}`);
});
