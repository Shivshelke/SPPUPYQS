/**
 * SYNAPSE SPPU PYQ — Main Server (MongoDB + Cloudinary)
 */
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const mongoose = require('mongoose');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Connect MongoDB ───────────────────────────────────────────────────────────
// ── Connect MongoDB ───────────────────────────────────────────────────────────
let connecting;
async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connecting) {
    connecting = mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000,
      socketTimeoutMS: 15000, maxPoolSize: 10
    }).finally(() => { connecting = null; });
  }
  return connecting;
}

// Middleware to ensure DB is connected for database-reliant routes
const ensureDbConnected = async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('Database connection failed in route middleware:', err);
    res.status(503).set({'Retry-After':'60', 'Cache-Control':'no-store'}).json({ error: 'Database temporarily unavailable.' });
  }
};

// ── Middleware ────────────────────────────────────────────────────────────────
// Security headers
app.use(helmet({ 
  contentSecurityPolicy: false,
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" }
}));

// Prevent NoSQL Injection
app.use(mongoSanitize());

// Global API rate limiting
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500, // limit each IP to 500 requests per windowMs
  message: { error: 'Too many requests from this IP, please try again after 15 minutes' }
});
app.use('/api', (req, res, next) => {
  res.set('X-Robots-Tag', 'noindex');
  next();
}, globalLimiter);
// Webhook must be parsed as raw body for signature verification
app.use('/api/payment/webhook', express.raw({ type: 'application/json' }));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const MongoStore = require('connect-mongo').default || require('connect-mongo');

app.use(session({
  secret: process.env.SESSION_SECRET || require('node:crypto').randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGODB_URI,
    collectionName: 'sessions',
    ttl: 24 * 60 * 60, // 1 day
    autoRemove: 'native'
  }),
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 24 * 60 * 60 * 1000 }
}));

// ── SEO Directory & Dynamic Injections Helper ─────────────────────────────────
const fs = require('fs');

const { subjectContent, escapeHtml, jsonLd } = require('./lib/subject-seo');

// Keep deployment aliases on the same canonical origin.
function getSiteBaseUrl() {
  try {
    return new URL(process.env.CANONICAL_ORIGIN || 'https://sppupyq.vercel.app').origin;
  } catch {
    return 'https://sppupyq.vercel.app';
  }
}

const { slug: slugify, cataloguePath: getSeoUrl, legacyTarget } = require('./lib/catalogue-routes');
const readCatalogue = require('./lib/catalogue-cache')(() =>
  require('./models/File').find({ contentType: 'regular' })
    .select('year branch subject pattern semester originalName downloadGate.enabled downloadGate.type')
    .sort({ isPinned: -1, uploadDate: -1, _id: -1 }).lean());

async function resolveBranchAndSubject(year, branchSlug, subjectSlug) {
  const branchPath = getSeoUrl(year, branchSlug);
  const rows = (await readCatalogue()).filter(f => f.year === year &&
    (!branchSlug || getSeoUrl(year, f.branch) === branchPath));
  const resolvedBranch = year === 'first' ? 'FE' : branchSlug ? rows[0]?.branch || branchSlug : null;
  const dbSubjects = [...new Set(rows.map(f => f.subject).filter(Boolean))];
  const files = subjectSlug ? rows.filter(f =>
    getSeoUrl(year, f.branch, f.subject) === branchPath + '/' + subjectSlug) : rows;
  return { resolvedBranch, dbSubjects, files, resolvedSubject: subjectSlug ? files[0]?.subject || subjectSlug : null };
}

let _seoDirectoryCache = { html: null, ts: 0 };
const SEO_DIR_TTL_MS = 15 * 60 * 1000; // 15 minutes

async function generateSeoDirectory(subset) {
  if (!subset && _seoDirectoryCache.html && (Date.now() - _seoDirectoryCache.ts) < SEO_DIR_TTL_MS) {
    return _seoDirectoryCache.html;
  }
  try {
    const allCombinations = subset || await readCatalogue();

    const grouped = {};
    allCombinations.forEach(f => {
      if (!f.year) return;
      const yr = f.year.toLowerCase();
      if (!grouped[yr]) {
        grouped[yr] = {
          label: yr.charAt(0).toUpperCase() + yr.slice(1) + ' Year',
          branches: {}
        };
      }
      const br = yr === 'first' ? 'FE' : f.branch;
      if (!br) return;
      if (!grouped[yr].branches[br]) {
        grouped[yr].branches[br] = new Set();
      }
      if (f.subject) {
        grouped[yr].branches[br].add(f.subject);
      }
    });

    let directoryHtml = `
<div class="seo-directory-section" style="margin-top: 5rem; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 4rem;">
  <details class="directory-section-collapse" style="background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 16px;">
    <summary style="padding: 1.5rem; font-size: 1.2rem; font-weight: 600; cursor: pointer; color: var(--accent); display: flex; justify-content: space-between; align-items: center; user-select: none; list-style: none;">
      <span style="font-family: 'Syne', sans-serif; font-size: 1.5rem; font-weight: 700;">View SPPU PYQ Catalog Directory</span>
      <span style="font-size: 1.2rem;">▼</span>
    </summary>
    <div style="padding: 0 1.5rem 1.5rem 1.5rem;">
      <p style="color: var(--text-secondary); text-align: left; font-size: 0.95rem; margin-top: 0.5rem; margin-bottom: 2rem; opacity: 0.8; line-height: 1.5;">
        Quickly navigate to Savitribai Phule Pune University previous year question papers by choosing your branch and subject catalog.
      </p>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 2rem;">
`;

    const yearOrder = ['first', 'second', 'third', 'fourth'];
    yearOrder.forEach(yearKey => {
      const yearVal = grouped[yearKey];
      if (!yearVal) return;

      directoryHtml += `
    <div style="background: rgba(255, 255, 255, 0.01); border: 1px solid rgba(255, 255, 255, 0.04); border-radius: 16px; padding: 1.8rem; backdrop-filter: blur(10px); display: flex; flex-direction: column;" class="directory-card">
      <h3 style="font-family: 'Syne', sans-serif; font-size: 1.25rem; font-weight: 700; color: var(--accent); margin-top: 0; margin-bottom: 1.2rem; border-bottom: 2px solid rgba(99, 102, 241, 0.2); padding-bottom: 0.5rem;">${yearVal.label}</h3>
      <div style="display: flex; flex-direction: column; gap: 1.2rem; flex-grow: 1;">
`;

      for (const [brKey, subjectsSet] of Object.entries(yearVal.branches)) {
        const branchUrl = getSeoUrl(yearKey, brKey, null);

        directoryHtml += `
        <details style="border: none; margin-bottom: 0.5rem;" class="directory-branch-details">
          <summary style="display: inline-flex; align-items: center; gap: 6px; background: rgba(99, 102, 241, 0.1); color: var(--accent); padding: 0.4rem 0.8rem; border-radius: 8px; font-weight: 600; font-size: 0.85rem; margin-bottom: 0.6rem; cursor: pointer; list-style: none; outline: none; user-select: none; width: max-content;" class="directory-branch-link">
            <span style="font-size: 0.95rem;">📁</span> SPPU ${escapeHtml(brKey)} <span class="details-arrow">▼</span>
          </summary>
          <ul style="list-style: none; padding: 0 0 0.5rem 0.5rem; margin: 0; display: flex; flex-direction: column; gap: 0.4rem; border-left: 1px solid var(--border); margin-left: 0.8rem; animation: slideFadeDown 0.25s ease-out;">
`;

        Array.from(subjectsSet).sort().forEach(sub => {
          const subUrl = getSeoUrl(yearKey, brKey, sub);
          directoryHtml += `
            <li style="margin: 0; padding: 0;">
              <a href="${subUrl}" style="display: flex; align-items: flex-start; gap: 8px; color: var(--text-secondary); text-decoration: none; font-size: 0.85rem; padding: 0.2rem 0.4rem; border-radius: 4px;" class="directory-subject-link">
                <span style="opacity: 0.6; margin-top: 2px;">📄</span>
                <span style="line-height: 1.4;">${escapeHtml(sub)}</span>
              </a>
            </li>
`;
        });

        directoryHtml += `
          </ul>
        </details>
`;
      }

      directoryHtml += `
      </div>
    </div>
`;
    });

    directoryHtml += `
      </div>
    </div>
  </details>
</div>
`;
    if (!subset) _seoDirectoryCache = { html: directoryHtml, ts: Date.now() };
    return directoryHtml;
  } catch (dirErr) {
    console.error('Directory generation error:', dirErr);
    return '';
  }
}

// ── Root SEO Route ────────────────────────────────────────────────────────────
app.get('/', ensureDbConnected, async (req, res) => {
  try {
    const base = getSiteBaseUrl(req);
    let html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
    const directoryHtml = await generateSeoDirectory();
    html = html.replace('<div id="seo-links-directory"></div>', () => directoryHtml);
    html = html.replace(/https:\/\/sppupyq\.vercel\.app/g, base);
    res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
    res.send(html);
  } catch (err) {
    res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

// ── Product SEO Route ─────────────────────────────────────────────────────────
app.get('/product.html', ensureDbConnected, async (req, res, next) => {
  const productId = req.query.id;
  if (!productId) return next();

  try {
    const Product = require('./models/Product');
    let p;
    if (require('mongoose').Types.ObjectId.isValid(productId)) {
      p = await Product.findById(productId);
    }
    if (!p) {
      p = await Product.findOne({ slug: productId });
    }
    if (!p) return next();

    let html = fs.readFileSync(path.join(__dirname, 'public', 'product.html'), 'utf8');
    
    const prodTitle = `${p.title.replace(/"/g, '&quot;')} | SYNAPSE Marketplace`;
    const prodDesc = (p.description || `Download verified SPPU Engineering study material for ${p.branch || 'all branches'}. Handwritten notes and solved PYQs on SYNAPSE.`).replace(/"/g, '&quot;');
    const base = getSiteBaseUrl(req);
    const prodImage = p.thumbnailUrl || p.previewUrl || `${base}/assets/og-image.png`;
    const prodUrl = `${base}/product.html?id=${p._id}`;
    const prodPrice = p.price || 0;

    const productSchema = {
      "@context": "https://schema.org",
      "@type": "Product",
      "name": p.title,
      "description": prodDesc,
      "image": prodImage,
      "category": p.category || "Study Material",
      "offers": {
        "@type": "Offer",
        "url": prodUrl,
        "priceCurrency": "INR",
        "price": prodPrice.toString(),
        "availability": "https://schema.org/InStock",
        "seller": {
          "@type": "Organization",
          "name": "SYNAPSE"
        }
      }
    };

    html = html.replace(/<title>[^<]+<\/title>/g, `<title>${prodTitle}</title>`);
    html = html.replace(/<link rel="canonical" href="[^"]*"/g, `<link rel="canonical" href="${prodUrl}"`);
    
    const seoTags = `
  <meta property="og:title" content="${prodTitle}">
  <meta property="og:description" content="${prodDesc}">
  <meta property="og:image" content="${prodImage}">
  <meta property="og:url" content="${prodUrl}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">
  ${JSON.stringify(productSchema, null, 2)}
  </script>
`;
    html = html.replace('</head>', `${seoTags}\n</head>`);
    html = html.replace('<h1 class="p-title" id="pTitle">SPPU Engineering Study Material</h1>', `<h1 class="p-title" id="pTitle">${p.title}</h1>`);
    res.set('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
    res.send(html);
  } catch (err) {
    console.error('SEO Product Error:', err);
    next(); // Fallback to static serving
  }
});

// ── Dynamic LLMs.txt for AI Crawlers (All Domains Supported) ──────────────────
app.get('/llms.txt', (req, res) => {
  try {
    const base = getSiteBaseUrl(req);
    let content = fs.readFileSync(path.join(__dirname, 'public', 'llms.txt'), 'utf8');
    content = content.replace(/https:\/\/sppupyq\.vercel\.app/g, base);
    res.type('text/plain; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
    res.send(content);
  } catch (e) {
    res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
    res.sendFile(path.join(__dirname, 'public', 'llms.txt'));
  }
});

app.get('/llms-full.txt', (req, res) => {
  try {
    const base = getSiteBaseUrl(req);
    let content = fs.readFileSync(path.join(__dirname, 'public', 'llms-full.txt'), 'utf8');
    content = content.replace(/https:\/\/sppupyq\.vercel\.app/g, base);
    res.type('text/plain; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
    res.send(content);
  } catch (e) {
    res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
    res.sendFile(path.join(__dirname, 'public', 'llms-full.txt'));
  }
});

// ── Dynamic Domain Middleware for Static HTML Files ───────────────────────────
app.get(/^[a-zA-Z0-9_./-]+\/$/, (req, res, next) => {
  if (req.path === '/' || req.path.startsWith('//')) return next();
  return res.redirect(301, req.path.replace(/\/+$/, '') + req.originalUrl.slice(req.path.length));
});
app.get('/index.html', (req, res) => res.redirect(301, '/' + req.originalUrl.slice(req.path.length)));
const PUBLIC_CACHEABLE_HTML = new Set([
  'index.html', 'articles.html', 'marketplace.html', 'about.html',
  'contact.html', 'privacy-policy.html', 'terms.html', 'disclaimer.html',
  'student-login.html', 'product.html', 'offline.html', '404.html'
]);

app.use((req, res, next) => {
  if (req.method === 'GET' && (req.path.endsWith('.html') || req.path === '/index.html')) {
    const filePath = req.path.replace(/^\//, '');
    const fullPath = path.join(__dirname, 'public', filePath);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      try {
        const base = getSiteBaseUrl(req);
        let content = fs.readFileSync(fullPath, 'utf8');
        content = content.replace(/https:\/\/sppupyq\.vercel\.app/g, base);
        res.type('text/html; charset=utf-8');
        if (PUBLIC_CACHEABLE_HTML.has(filePath)) {
          res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
        }
        return res.send(content);
      } catch (e) {
        return next();
      }
    }
  }
  next();
});

// ── Static files with Edge & Browser Caching ──────────────────────────────────
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: '1d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('/sw.js')) {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (/\.(css|js|png|jpg|jpeg|gif|ico|svg|woff2?|webp)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (/\.html$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
    }
  }
}));

// ── SEO Files ─────────────────────────────────────────────────────────────────
app.get('/robots.txt', (req, res) => {
  const base = getSiteBaseUrl(req);
  res.type('text/plain');
  res.set('Cache-Control', 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800');
  res.send(`User-agent: *
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: GPTBot
Allow: /
Content-Signal: search=yes, ai-input=yes, ai-train=no

User-agent: ChatGPT-User
Allow: /

User-agent: Google-Extended
Allow: /
Content-Signal: search=yes, ai-input=yes, ai-train=no

User-agent: CCBot
Allow: /

User-agent: anthropic-ai
Allow: /
Content-Signal: search=yes, ai-input=yes, ai-train=no

User-agent: PerplexityBot
Allow: /
Content-Signal: search=yes, ai-input=yes, ai-train=no

Sitemap: ${base}/sitemap.xml`);
});

// ── Google AdSense ads.txt ────────────────────────────────────────────────────
app.get('/ads.txt', (req, res) => {
  res.type('text/plain');
  res.set('Cache-Control', 'public, max-age=0, s-maxage=604800, stale-while-revalidate=2592000');
  res.send('google.com, pub-6906861946957043, DIRECT, f08c47fec0942fa0');
});

const { guides, renderGuide } = require('./lib/study-guides');
for (const guide of guides) {
  const route = '/guides/' + guide.slug;
  app.get(guide.old, (req, res) => res.redirect(301, route));
  app.get(route, (req, res) => {
    const template = fs.readFileSync(path.join(__dirname, 'public', 'articles.html'), 'utf8');
    res.set('Cache-Control', 'public, max-age=0, s-maxage=3600')
      .type('html').send(renderGuide(template, guide, getSiteBaseUrl(req)));
  });
}

app.get('/sitemap.xml', ensureDbConnected, async (req, res) => {
  try {
    const base = getSiteBaseUrl(req);
    // Create a set of unique URLs
    const urls = new Set();
    urls.add(`${base}/`);
    urls.add(`${base}/marketplace.html`);
    urls.add(`${base}/articles.html`);
    for (const guide of guides) urls.add(base + '/guides/' + guide.slug);
    urls.add(`${base}/about.html`);
    urls.add(`${base}/contact.html`);
    urls.add(`${base}/sppu-pyq-drive-2024-pattern`);
    urls.add(`${base}/sppu-dsa-question-paper-2024-pattern`);
    urls.add(`${base}/sppu-question-paper-2019-pattern`);

    // Include only routes backed by regular papers.
    const years = new Set(['first', 'second', 'third', 'fourth']);
    const files = await readCatalogue();
    files.forEach(f => {
      if (years.has(f.year) && slugify(f.subject)) {
        urls.add(`${base}${getSeoUrl(f.year, null, null)}`);
        if (f.year === 'first') {
          if (f.subject) {
            urls.add(`${base}${getSeoUrl('first', 'FE', f.subject)}`);
          }
        } else if (f.branch) {
          urls.add(`${base}${getSeoUrl(f.year, f.branch, null)}`);
          if (f.subject) {
            urls.add(`${base}${getSeoUrl(f.year, f.branch, f.subject)}`);
          }
        }
      }
    });

    const cleanedUrls = Array.from(urls).sort();

    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${cleanedUrls.map(url => `  <url>
    <loc>${url.replace(/&/g, '&amp;')}</loc>
  </url>`).join('\n')}
</urlset>`;

    res.header('Content-Type', 'text/xml');
    res.header('Cache-Control', 'public, max-age=0, s-maxage=1800, stale-while-revalidate=3600');
    res.send(sitemap.trim());
  } catch (err) {
    console.error('Sitemap generation error:', err);
    res.status(503).set('Retry-After', '60').send('Sitemap temporarily unavailable');
  }
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/auth', require('./routes/auth'));
app.use('/api', ensureDbConnected, require('./routes/api'));
app.use('/admin', ensureDbConnected, require('./routes/admin'));
app.use('/student', ensureDbConnected, require('./routes/student'));
app.use('/api/marketplace', ensureDbConnected, require('./routes/marketplace'));
app.use('/api/payment', ensureDbConnected, require('./routes/payment'));



// ── 301 Redirect for legacy Catalog URLs ──────────────────────────────────────
app.get('/catalog/:year/:branch?/:subject?', (req, res) => {
  const { year, branch, subject } = req.params;
  if (!['first','second','third','fourth','final'].includes(year)) return res.sendStatus(404);
  const feSubject = year === 'first' && branch && !['fe','fe-engineering'].includes(slugify(branch)) ? branch : null;
  const topic = subject || feSubject;
  const normalized = topic === 'deld' ? 'digital-electronics-and-logic-design' :
    topic === 'data-structure' ? 'data-structures' : topic;
  const newUrl = getSeoUrl(year, branch, normalized);
  return res.redirect(301, newUrl);
});

// ── 301 Redirects for typo slugs, short aliases, and bogus pattern URLs ───────
app.get('/second-year-aiml-engineering/data-structures-algoriths', (req, res) => {
  return res.redirect(301, '/second-year-aiml-engineering/data-structures-algorithms');
});
app.get('/sppu-2025-pattern', (req, res) => {
  return res.redirect(301, '/sppu-pyq-drive-2024-pattern');
});
app.get('/sppu-pyq-2024-pattern', (req, res) => {
  return res.redirect(301, '/sppu-pyq-drive-2024-pattern');
});
app.get('/deld', (req, res) => {
  return res.redirect(301, '/second-year-computer-engineering/digital-electronics-and-logic-design');
});
app.get('/m2', (req, res) => {
  return res.redirect(301, '/first-year-fe-engineering/engineering-mathematics-ii');
});
app.get('/dsa', (req, res) => {
  return res.redirect(301, '/second-year-computer-engineering/data-structures-and-algorithms-2019-pattern');
});

// ── Complete SPPU PYQ Drive 2024 Pattern Route ────────────────────────────────
app.get('/sppu-pyq-drive-2024-pattern', ensureDbConnected, async (req, res) => {
  try {
    const base = getSiteBaseUrl(req);
    let html = fs.readFileSync(path.join(__dirname, 'public', 'sppu-pyq-drive-2024-pattern.html'), 'utf8');
    const directoryHtml = await generateSeoDirectory();
    html = html.replace('<div id="seo-links-directory"></div>', () => directoryHtml);
    html = html.replace(/https:\/\/sppupyq\.vercel\.app/g, base);
    res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
    res.send(html);
  } catch (err) {
    res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
    res.sendFile(path.join(__dirname, 'public', 'sppu-pyq-drive-2024-pattern.html'));
  }
});

// ── Catalog SEO Dynamic Meta Injection ────────────────────────────────────────
app.get('/:yearSlug/:subjectSlug?', ensureDbConnected, async (req, res, next) => {
  const base = getSiteBaseUrl(req);
  const { yearSlug, subjectSlug } = req.params;
  
  if (!subjectSlug) {
    const direct = {
      'pune-university-engineering-question-papers': '/',
      'sppu-engineering-pyq-2024-pattern': '/sppu-pyq-drive-2024-pattern',
      'sppu-m2-pyq': '/first-year-fe-engineering/engineering-mathematics-ii',
      'deld-subject': '/second-year-computer-engineering/digital-electronics-and-logic-design',
      'deld-subject-in-engineering': '/second-year-computer-engineering/digital-electronics-and-logic-design',
      'sppu-previous-year-question-paper-2024-pattern': '/sppu-pyq-drive-2024-pattern'
    };
    if (Object.hasOwn(direct, yearSlug)) return res.redirect(301, direct[yearSlug]);
    if (/^[a-z0-9-]+-pattern(?:-[a-z0-9-]+)?$/.test(yearSlug) && !yearSlug.includes('-year-')) {
      try {
        const target = legacyTarget(req.path, await readCatalogue());
        if (target && target !== req.path) return res.redirect(301, target);
      } catch (error) {
        return res.status(503).set('Retry-After', '60').send('Catalogue temporarily unavailable');
      }
    }
  }

  // Regex to match the new SEO-friendly year slugs e.g., first-year-fe-engineering
  const match = yearSlug.match(/^(first|second|third|fourth|final)-year-(.+)$/);
  if (!match) {
    return next(); // Not a catalog route, pass to the next handler
  }
  
  let year = match[1];
  if (year === 'final') year = 'fourth';
  
  let branchSlug = match[2];
  if (branchSlug === 'fe-engineering') {
    branchSlug = 'fe';
  } else if (branchSlug === 'engineering') {
    branchSlug = null; // Bare year page
  } else if (branchSlug.endsWith('-engineering')) {
    branchSlug = branchSlug.replace(/-engineering$/, '');
  }

  let catalogue;
  try {
    catalogue = await resolveBranchAndSubject(year, branchSlug, subjectSlug);
  } catch (error) {
    console.error('Catalogue lookup failed', error);
    return res.status(503).set('Retry-After', '60').sendFile(path.join(__dirname, 'public', 'index.html'));
  }
  const { resolvedBranch, resolvedSubject, dbSubjects, files } = catalogue;

  const is2019 = (subjectSlug && subjectSlug.includes('2019')) || (resolvedSubject && resolvedSubject.includes('2019'));
  const patternLabel = is2019 ? '2019 Pattern (legacy)' : '2024 Pattern';

  // Check for specific striking-distance subject abbreviations
  const isDsa = /data\s*structures?|dsa/i.test(resolvedSubject || '') || /data-structures?|dsa/i.test(subjectSlug || '');
  const isDeld = /deld|digital\s*electronics.*logic\s*design/i.test(resolvedSubject || '') || /deld|digital-electronics.*logic-design/i.test(subjectSlug || '');
  const isM2 = /engineering\s*mathematics.*(?:ii|2)\b|m2|m-2/i.test(resolvedSubject || '') || /engineering-mathematics.*(?:ii|2)\b|m2|m-2/i.test(subjectSlug || '');

  let title = `SPPU PYQ ${patternLabel} — Pune University Engineering Question Papers | SYNAPSE`;
  let description = `Download SPPU Engineering Previous Year Question Papers (PYQs) for ${patternLabel}. Free access to all branches: Computer, IT, Mechanical, Civil, E&TC, and more.`;

  const formattedYear = year.charAt(0).toUpperCase() + year.slice(1);
  const formattedBranch = resolvedBranch || '';
  const formattedSubject = resolvedSubject || '';

  if (isDsa) {
    title = `Data Structures and Algorithms (DSA) – SPPU PYQ ${patternLabel} | SYNAPSE`;
    description = `Download SPPU Data Structures and Algorithms (DSA) question papers for ${patternLabel} in PDF format. Free Insem & Endsem previous year question papers with solutions.`;
  } else if (isDeld) {
    title = `Digital Electronics & Logic Design (DELD) – SPPU PYQ ${patternLabel} | SYNAPSE`;
    description = `Download SPPU Digital Electronics & Logic Design (DELD) question papers for engineering students. Free Insem & Endsem ${patternLabel} PYQ PDFs for Computer & AIML.`;
  } else if (isM2) {
    title = `Engineering Mathematics II (M2) – SPPU PYQ ${patternLabel} | SYNAPSE`;
    description = `Download SPPU Engineering Mathematics II (M2) previous year question papers (PYQs) for ${patternLabel}. Free Insem and Endsem FE PDF downloads on SYNAPSE.`;
  } else if (resolvedSubject) {
    title = `${formattedSubject} SPPU PYQ ${patternLabel} (Insem & Endsem) | ${formattedBranch || 'First Year'} — SYNAPSE`;
    description = `Download Savitribai Phule Pune University (SPPU) Insem & Endsem previous year question papers (PYQs) for ${formattedSubject} (${formattedBranch || 'First Year'}). Free PDF downloads for ${patternLabel}.`;
  } else if (resolvedBranch) {
    title = `${formattedBranch} (${formattedYear} Year) SPPU Engineering PYQs (Insem & Endsem) — SYNAPSE`;
    description = `Access Savitribai Phule Pune University (SPPU) Engineering ${formattedBranch} branch previous year question papers (PYQs) for Insem & Endsem exams.`;
  } else if (year) {
    title = `${formattedYear} Year SPPU Engineering PYQs (Insem & Endsem) — SYNAPSE`;
    description = `Browse Savitribai Phule Pune University (SPPU) Engineering previous year question papers (PYQs) for ${formattedYear} Year Insem & Endsem exams.`;
  }

  // Construct Breadcrumbs
  const breadcrumbList = [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "Home",
      "item": `${base}/`
    }
  ];

  if (year) {
    breadcrumbList.push({
      "@type": "ListItem",
      "position": 2,
      "name": `${formattedYear} Year`,
      "item": `${base}${getSeoUrl(year, null, null)}`
    });
  }

  if (branchSlug && year !== 'first') {
    breadcrumbList.push({
      "@type": "ListItem",
      "position": 3,
      "name": formattedBranch,
      "item": `${base}${getSeoUrl(year, branchSlug, null)}`
    });
  }

  if (subjectSlug) {
    const pos = breadcrumbList.length + 1;
    const urlPath = base + getSeoUrl(year, resolvedBranch, resolvedSubject);
    breadcrumbList.push({
      "@type": "ListItem",
      "position": pos,
      "name": formattedSubject,
      "item": urlPath
    });
  }

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": breadcrumbList
  };

  try {
    let html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
    html = html.replace(/https:\/\/sppupyq\.vercel\.app/g, base);

    if (!files.length && subjectSlug) {
      const alternatives = {
        'deld': 'digital-electronics-and-logic-design',
        'data-structure': 'data-structures',
        'data-structures-algorithms-course-2019-pattern': 'data-structures-algorithms',
        'universal-human-values-uhv': 'universal-human-values',
        'signals-and-systems': 'signals-systems'
      };
      const target = alternatives[subjectSlug];
      const match = dbSubjects.find(name => slugify(name) === target);
      if (match) return res.redirect(301, getSeoUrl(year, resolvedBranch, match));
    }
    // Older bookmarks used a generic slug for the 2019 DSA course.
    if (!files.length && req.path === '/second-year-computer-engineering/data-structures-and-algorithms' &&
        dbSubjects.some(name => slugify(name) === 'data-structures-and-algorithms-2019-pattern')) {
      return res.redirect(302, req.path + '-2019-pattern');
    }
    const canonicalPath = getSeoUrl(year, resolvedBranch, resolvedSubject);
    if (files.length && canonicalPath !== req.path) {
      const pattern = ['2019','2024'].includes(req.query.pattern) ? '?pattern=' + req.query.pattern : '';
      return res.redirect(301, canonicalPath + pattern);
    }
    if (!files.length) html = html.replace('content="index, follow"', 'content="noindex, follow"');
    if (subjectSlug) {
      const escape = escapeHtml;
      const course = year === 'first' ? 'First Year' : [formattedYear + ' Year', formattedBranch].filter(Boolean).join(' · ');
      const parent = getSeoUrl(year, resolvedBranch, null);
      const related = dbSubjects.filter(name => name && name !== resolvedSubject)
        .sort().slice(0, 4).map(name => ({ name, path: getSeoUrl(year, resolvedBranch, name) }));
      html = html.replace('<head>', () => '<head><meta name="catalogue-subject" content="' + escape(formattedSubject) + '">');
      html = subjectContent(html, { base, path: getSeoUrl(year, resolvedBranch, resolvedSubject),
        subject: formattedSubject, course, files, related, parent });
      const patterns = [...new Set(files.map(file => file.pattern || '2024'))].sort().reverse();
      const key = slugify(formattedSubject);
      const name = formattedSubject + (key === 'engineering-mathematics-ii' ? ' (M2)' :
        key === 'universal-human-values' ? ' (UHV)' : '');
      const pattern = patterns.length ? patterns.join(' & ') + ' Pattern' : course;
      title = escape(`SPPU ${name} PYQ PDF | ${pattern} | ${course}`);
      const detail = files.some(f => String(f._id) === '69cbe21bcd1d8199ce395a6e')
        ? 'Review BSC-151-BES questions on integration and differential equations.'
        : files.some(f => String(f._id) === '6aecb84f776326153c68e377')
          ? 'Review OE-204-DB questions on digital payments, IoT and mobile marketing.'
          : 'Compare exam sessions and preview available PDFs.';
      description = escape(`SPPU ${name} previous year question papers for ${course}. ` +
        (files.length ? `${pattern}. ${detail}` : 'Check back for new uploads.'));
      html = html.replace(/<p class="hero-sub">[^<]*<\/p>/, () => `<p class="hero-sub">${description}</p>`);
    }

    // Replace Meta Tags dynamically
    html = html.replace(/<title>[^<]+<\/title>/g, `<title>${title}</title>`);
    html = html.replace(/<meta name="title" content="[^"]+"/g, `<meta name="title" content="${title}"`);
    html = html.replace(/<meta name="description"\s+content="[^"]+"/g, `<meta name="description" content="${description}"`);
    const canonicalUrl = base + getSeoUrl(year, resolvedBranch, resolvedSubject);
    html = html.replace(/<meta property="og:title" content="[^"]+"/g, `<meta property="og:title" content="${title}"`);
    html = html.replace(/<meta property="og:description"\s+content="[^"]+"/g, `<meta property="og:description" content="${description}"`);
    html = html.replace(/<meta property="og:url" content="[^"]+"/g, `<meta property="og:url" content="${canonicalUrl}"`);
    html = html.replace(/<meta property="twitter:title" content="[^"]+"/g, `<meta property="twitter:title" content="${title}"`);
    html = html.replace(/<meta property="twitter:description"\s+content="[^"]+"/g, `<meta property="twitter:description" content="${description}"`);
    html = html.replace(/<meta property="twitter:url" content="[^"]+"/g, `<meta property="twitter:url" content="${canonicalUrl}"`);
    html = html.replace(/<link rel="canonical" href="[^"]+"/g, `<link rel="canonical" href="${canonicalUrl}"`);

    // Inject Breadcrumb Schema (index.html already includes FAQPage)
    const schemaScript = `
  <script type="application/ld+json">
  ${jsonLd(breadcrumbSchema)}
  </script>
</head>`;
    html = html.replace('</head>', () => schemaScript);

    // Dynamic Hero Header replacement for SEO
    let mainHeading = formattedSubject 
      ? `SPPU ${escapeHtml(formattedSubject)} <span class="accent">PYQs</span>`
      : (formattedBranch 
          ? `SPPU ${formattedBranch} <span class="accent">PYQs</span>`
          : `SPPU ${formattedYear} Year <span class="accent">PYQs</span>`);
    
    const mainSub = formattedSubject 
      ? `Download Savitribai Phule Pune University (SPPU) Insem and Endsem question papers for ${formattedSubject} (${formattedBranch || 'First Year'}).`
      : (formattedBranch 
          ? `Browse and download previous year question papers (PYQs) for SPPU ${formattedBranch} engineering students.`
          : `Access Savitribai Phule Pune University previous year question papers for ${formattedYear} Year engineering.`);

    html = html.replace('<h1>SPPU <span class="accent">PYQ</span> Portal</h1>', `<h1>${mainHeading}</h1>`);
    html = html.replace('<p class="hero-sub">The most organized archive of previous year question papers for Pune University students.</p>', `<p class="hero-sub">${mainSub}</p>`);

    // Inject dynamic SEO footer directory links
    const directoryHtml = await generateSeoDirectory();
    html = html.replace('<div id="seo-links-directory"></div>', () => directoryHtml);

    res.set('Cache-Control', 'public, max-age=0, s-maxage=900, stale-while-revalidate=3600');
    res.send(html);
  } catch (err) {
    console.error('Catalogue rendering failed', err);
    res.status(503).set('Retry-After', '60').sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

// ── Catch-all Programmatic SEO Route ──────────────────────────────────────────
app.get('*', async (req, res) => {
  try {
    const base = getSiteBaseUrl(req);
    const urlPath = req.path.substring(1).toLowerCase();

    const legacy = urlPath === 'sppu-question-paper-2019-pattern';
    if (legacy || urlPath === 'sppu-dsa-question-paper-2024-pattern') {
      const rows = (await readCatalogue()).filter(f => legacy ? f.pattern === '2019' :
        (f.pattern || '2024') === '2024' && /data structures?|\bdsa\b/i.test(f.subject));
      let html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
      html = html.replace(/https:\/\/sppupyq\.vercel\.app/g, base);
      const title = legacy ? 'SPPU Question Paper 2019 Pattern (legacy) — Engineering PYQ PDF | SYNAPSE'
        : 'Data Structures and Algorithms (DSA) – SPPU PYQ 2024 Pattern | SYNAPSE';
      const headingToUse = legacy ? 'SPPU Question Paper 2019 Pattern <span class="accent">(legacy)</span>'
        : 'SPPU Data Structures and Algorithms (DSA) <span class="accent">PYQs</span>';
      const description = `Browse ${rows.length} ${legacy ? '2019 pattern' : '2024 pattern Data Structures'} papers. Choose your branch and subject in the catalogue directory to check available exam sessions.`;
      if (!rows.length) html = html.replace('content="index, follow"', 'content="noindex, follow"');

      // Replace Meta Tags dynamically
      html = html.replace(/<title>[^<]+<\/title>/g, `<title>${title}</title>`);
      html = html.replace(/<meta name="title" content="[^"]+"/g, `<meta name="title" content="${title}"`);
      html = html.replace(/<meta name="description"\s+content="[^"]+"/g, `<meta name="description" content="${description}"`);
      const canonicalUrl = `${base}${req.path}`;
      html = html.replace(/<meta property="og:title" content="[^"]+"/g, `<meta property="og:title" content="${title}"`);
      html = html.replace(/<meta property="og:description"\s+content="[^"]+"/g, `<meta property="og:description" content="${description}"`);
      html = html.replace(/<meta property="og:url" content="[^"]+"/g, `<meta property="og:url" content="${canonicalUrl}"`);
      html = html.replace(/<meta property="twitter:title" content="[^"]+"/g, `<meta property="twitter:title" content="${title}"`);
      html = html.replace(/<meta property="twitter:description"\s+content="[^"]+"/g, `<meta property="twitter:description" content="${description}"`);
      html = html.replace(/<meta property="twitter:url" content="[^"]+"/g, `<meta property="twitter:url" content="${canonicalUrl}"`);
      html = html.replace(/<link rel="canonical" href="[^"]+"/g, `<link rel="canonical" href="${canonicalUrl}"`);

      // Dynamic Hero Header replacement

      html = html.replace('<h1>SPPU <span class="accent">PYQ</span> Portal</h1>', `<h1 style="font-size: clamp(2rem, 5vw, 3.8rem); font-family: 'DM Sans', sans-serif; letter-spacing: -0.03em; font-weight: 800; line-height: 1.1; background: linear-gradient(135deg, var(--text) 0%, var(--accent) 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; display: inline-block; padding-bottom: 0.1em; margin-bottom: 1rem; text-align: center;">${headingToUse}</h1>`);
      html = html.replace('<p class="hero-sub">The most organized archive of previous year question papers for Pune University students.</p>', `<p class="hero-sub">${description}</p>`);

      const directoryHtml = await generateSeoDirectory(rows);
      html = html.replace('<div id="seo-links-directory"></div>', () => directoryHtml);
      res.set('Cache-Control', 'public, max-age=0, s-maxage=43200, stale-while-revalidate=604800');
      return res.send(html);
    }

    // ── Default fallback for any unmatched routes: Real 404 (Eliminates Soft-404)
    res.set('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
    if (req.path.match(/\.(png|jpg|jpeg|gif|webp|svg|ico|css|js|json|xml|txt|pdf|map|woff2?|ttf)$/i) || req.path.startsWith('/.well-known/')) {
      return res.status(404).type('text/plain').send('404 Not Found');
    }

    if (req.accepts('json') && !req.accepts('html')) {
      return res.status(404).json({ error: 'Route not found' });
    }

    return res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
  } catch (err) {
    console.error('Catch-all SEO generation error:', err);
    return res.status(503).set('Retry-After', '60').send('Temporarily unavailable');
  }
});

// ── Local dev server ──────────────────────────────────────────────────────────
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🧠 SYNAPSE running at http://localhost:${PORT}`);
  });
}

// ── Export for Vercel serverless ──────────────────────────────────────────────
module.exports = app;
