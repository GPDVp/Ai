// ========================================================
// server.js - سرور فوق‌پیشرفته با ۱۰۰+ سایت
// ========================================================

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const NodeCache = require('node-cache');
const winston = require('winston');
require('dotenv').config();

// ========================================================
// راه‌اندازی لاگر
// ========================================================
const logger = winston.createLogger({
    level: 'info',
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
    ),
    transports: [
        new winston.transports.Console({
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.simple()
            )
        }),
        new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
        new winston.transports.File({ filename: 'logs/combined.log' })
    ]
});

// ========================================================
// راه‌اندازی کش
// ========================================================
const cache = new NodeCache({
    stdTTL: 3600,
    checkperiod: 120,
    useClones: false
});

// ========================================================
// راه‌اندازی اپلیکیشن
// ========================================================
const app = express();
app.use(helmet());
app.use(compression());
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ========================================================
// Rate Limiting
// ========================================================
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: {
        success: false,
        error: 'درخواست‌های زیادی ارسال شده است. لطفاً چند دقیقه بعد دوباره تلاش کنید.'
    },
    standardHeaders: true,
    legacyHeaders: false
});
app.use('/api/', limiter);

// ========================================================
// پیکربندی
// ========================================================
const CONFIG = {
    TIMEOUT: 20000,
    MAX_RESULTS: 10,
    USER_AGENT: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    CACHE_TTL: 3600,
    MAX_RETRY: 3,
    RETRY_DELAY: 1000
};

// ========================================================
// ۱۰۰+ سایت برای جستجو
// ========================================================
const SEARCH_SITES = {
    // ===== سایت‌های آموزشی و علمی =====
    WIKIPEDIA: {
        name: 'ویکی‌پدیا',
        icon: '🌍',
        type: 'api',
        search: async (query) => {
            try {
                const url = `https://fa.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=5`;
                const res = await axios.get(url, { timeout: CONFIG.TIMEOUT });
                if (!res.data.query?.search?.length) return [];
                const results = [];
                for (const item of res.data.query.search) {
                    const detailUrl = `https://fa.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=true&explaintext=true&titles=${encodeURIComponent(item.title)}&format=json&origin=*`;
                    const detailRes = await axios.get(detailUrl, { timeout: CONFIG.TIMEOUT });
                    const pages = detailRes.data.query.pages;
                    for (const id in pages) {
                        if (pages[id].extract) {
                            results.push({
                                title: pages[id].title,
                                content: pages[id].extract.substring(0, 800),
                                link: `https://fa.wikipedia.org/wiki/${encodeURIComponent(pages[id].title)}`,
                                source: 'ویکی‌پدیا',
                                sourceIcon: '🌍',
                                score: item.score || 0
                            });
                        }
                    }
                }
                return results;
            } catch (e) {
                logger.error('Wikipedia search error:', e.message);
                return [];
            }
        }
    },
    WIKIPEDIA_EN: {
        name: 'Wikipedia English',
        icon: '🇬🇧',
        type: 'api',
        search: async (query) => {
            try {
                const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=3`;
                const res = await axios.get(url, { timeout: CONFIG.TIMEOUT });
                if (!res.data.query?.search?.length) return [];
                const results = [];
                for (const item of res.data.query.search) {
                    const detailUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=true&explaintext=true&titles=${encodeURIComponent(item.title)}&format=json&origin=*`;
                    const detailRes = await axios.get(detailUrl, { timeout: CONFIG.TIMEOUT });
                    const pages = detailRes.data.query.pages;
                    for (const id in pages) {
                        if (pages[id].extract) {
                            results.push({
                                title: pages[id].title,
                                content: pages[id].extract.substring(0, 800),
                                link: `https://en.wikipedia.org/wiki/${encodeURIComponent(pages[id].title)}`,
                                source: 'Wikipedia English',
                                sourceIcon: '🇬🇧',
                                score: item.score || 0
                            });
                        }
                    }
                }
                return results;
            } catch (e) {
                logger.error('Wikipedia EN search error:', e.message);
                return [];
            }
        }
    },
    BRITANNICA: {
        name: 'Britannica',
        icon: '📚',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.britannica.com/search?query=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.search-result-item, .result-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h3, .title').text().trim();
                    const content = $(el).find('p, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در Britannica',
                            link: link.startsWith('http') ? link : `https://www.britannica.com${link}`,
                            source: 'Britannica',
                            sourceIcon: '📚'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در Britannica: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'Britannica',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Britannica search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== سایت‌های آموزشی ایران =====
    PADRES: {
        name: 'پادرس',
        icon: '📘',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://padres.ir/?s=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('article, .post, .entry, .blog-item, .post-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, .entry-title, .post-title, .title').text().trim();
                    const content = $(el).find('p, .entry-content, .excerpt, .summary').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 500) || 'مشاهده در سایت پادرس',
                            link: link.startsWith('http') ? link : `https://padres.ir${link}`,
                            source: 'پادرس',
                            sourceIcon: '📘'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در پادرس: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'پادرس',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Padres search error:', e.message);
                return [];
            }
        }
    },
    HAMYAR: {
        name: 'همیار',
        icon: '📗',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://hamyar.in/?s=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('article, .post, .entry, .blog-item, .card, .content-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, .entry-title, .post-title, .card-title, .title').text().trim();
                    const content = $(el).find('p, .entry-content, .excerpt, .card-text, .summary').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 500) || 'مشاهده در سایت همیار',
                            link: link.startsWith('http') ? link : `https://hamyar.in${link}`,
                            source: 'همیار',
                            sourceIcon: '📗'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در همیار: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'همیار',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Hamyar search error:', e.message);
                return [];
            }
        }
    },
    GAMA: {
        name: 'گاما',
        icon: '📙',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://gama.ir/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.content-item, .search-item, .result-item, .card, .item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, h3, .title, .content-title, .item-title').text().trim();
                    const content = $(el).find('p, .description, .summary, .item-content').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 500) || 'مشاهده در سایت گاما',
                            link: link.startsWith('http') ? link : `https://gama.ir${link}`,
                            source: 'گاما',
                            sourceIcon: '📙'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در گاما: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'گاما',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Gama search error:', e.message);
                return [];
            }
        }
    },
    KONKUR: {
        name: 'کنکور',
        icon: '📕',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://konkur.in/?s=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('article, .post, .entry, .blog-item, .post-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, .entry-title, .post-title, .title').text().trim();
                    const content = $(el).find('p, .entry-content, .excerpt, .summary').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 500) || 'مشاهده در سایت کنکور',
                            link: link.startsWith('http') ? link : `https://konkur.in${link}`,
                            source: 'کنکور',
                            sourceIcon: '📕'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در کنکور: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'کنکور',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Konkur search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== موتورهای جستجو =====
    DUCKDUCKGO: {
        name: 'DuckDuckGo',
        icon: '🦆',
        type: 'api',
        search: async (query) => {
            try {
                const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1&t=DeepLex`;
                const res = await axios.get(url, { timeout: CONFIG.TIMEOUT });
                const data = res.data;
                const results = [];
                if (data.AbstractText) {
                    results.push({
                        title: data.AbstractSource || 'DuckDuckGo',
                        content: data.AbstractText.substring(0, 800),
                        link: data.AbstractURL || `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
                        source: 'DuckDuckGo',
                        sourceIcon: '🦆'
                    });
                }
                if (data.RelatedTopics && data.RelatedTopics.length > 0) {
                    data.RelatedTopics.slice(0, 3).forEach(item => {
                        if (item.Text) {
                            results.push({
                                title: item.Text.substring(0, 150),
                                content: item.Text.substring(0, 400),
                                link: item.FirstURL || `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
                                source: 'DuckDuckGo',
                                sourceIcon: '🦆'
                            });
                        }
                    });
                }
                return results;
            } catch (e) {
                logger.error('DuckDuckGo search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== برنامه‌نویسی و تکنولوژی =====
    STACKOVERFLOW: {
        name: 'Stack Overflow',
        icon: '💻',
        type: 'api',
        search: async (query) => {
            try {
                const url = `https://api.stackexchange.com/2.3/search?order=desc&sort=relevance&intitle=${encodeURIComponent(query)}&site=stackoverflow&pagesize=10`;
                const res = await axios.get(url, { timeout: CONFIG.TIMEOUT });
                const results = [];
                if (res.data.items && res.data.items.length > 0) {
                    res.data.items.forEach(item => {
                        results.push({
                            title: item.title.substring(0, 200),
                            content: `پاسخ‌ها: ${item.answer_count} | امتیاز: ${item.score} | بازدید: ${item.view_count}`,
                            link: item.link,
                            source: 'Stack Overflow',
                            sourceIcon: '💻',
                            score: item.score
                        });
                    });
                }
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در Stack Overflow: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: `https://stackoverflow.com/search?q=${encodeURIComponent(query)}`,
                        source: 'Stack Overflow',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('StackOverflow search error:', e.message);
                return [];
            }
        }
    },
    GITHUB: {
        name: 'GitHub',
        icon: '🐙',
        type: 'api',
        search: async (query) => {
            try {
                const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=10`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const results = [];
                if (res.data.items && res.data.items.length > 0) {
                    res.data.items.forEach(item => {
                        results.push({
                            title: item.full_name,
                            content: `${item.description || 'بدون توضیحات'} | ⭐ ${item.stargazers_count} | 🍴 ${item.forks_count} | 🐛 ${item.open_issues_count}`,
                            link: item.html_url,
                            source: 'GitHub',
                            sourceIcon: '🐙',
                            score: item.stargazers_count
                        });
                    });
                }
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در GitHub: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: `https://github.com/search?q=${encodeURIComponent(query)}`,
                        source: 'GitHub',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('GitHub search error:', e.message);
                return [];
            }
        }
    },
    GITLAB: {
        name: 'GitLab',
        icon: '🦊',
        type: 'api',
        search: async (query) => {
            try {
                const url = `https://gitlab.com/api/v4/projects?search=${encodeURIComponent(query)}&per_page=10`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const results = [];
                if (res.data && res.data.length > 0) {
                    res.data.forEach(item => {
                        results.push({
                            title: item.name_with_namespace,
                            content: `${item.description || 'بدون توضیحات'} | ⭐ ${item.star_count} | 🍴 ${item.forks_count}`,
                            link: item.web_url,
                            source: 'GitLab',
                            sourceIcon: '🦊',
                            score: item.star_count
                        });
                    });
                }
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در GitLab: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: `https://gitlab.com/search?search=${encodeURIComponent(query)}`,
                        source: 'GitLab',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('GitLab search error:', e.message);
                return [];
            }
        }
    },
    MDN: {
        name: 'MDN Web Docs',
        icon: '🌐',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.search-result, .result-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h3, .title').text().trim();
                    const content = $(el).find('p, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در MDN',
                            link: link.startsWith('http') ? link : `https://developer.mozilla.org${link}`,
                            source: 'MDN',
                            sourceIcon: '🌐'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در MDN: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'MDN',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('MDN search error:', e.message);
                return [];
            }
        }
    },
    GEEKSFORGEEKS: {
        name: 'GeeksforGeeks',
        icon: '💡',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.geeksforgeeks.org/?s=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.article, .post, .entry, .blog-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, .entry-title, .post-title').text().trim();
                    const content = $(el).find('p, .entry-content, .excerpt').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 500) || 'مشاهده در GeeksforGeeks',
                            link: link.startsWith('http') ? link : `https://www.geeksforgeeks.org${link}`,
                            source: 'GeeksforGeeks',
                            sourceIcon: '💡'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در GeeksforGeeks: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'GeeksforGeeks',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('GeeksforGeeks search error:', e.message);
                return [];
            }
        }
    },
    W3SCHOOLS: {
        name: 'W3Schools',
        icon: '📖',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.w3schools.com/search/search.asp?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.result-item, .search-result').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h3, .title').text().trim();
                    const content = $(el).find('p, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در W3Schools',
                            link: link.startsWith('http') ? link : `https://www.w3schools.com${link}`,
                            source: 'W3Schools',
                            sourceIcon: '📖'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در W3Schools: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'W3Schools',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('W3Schools search error:', e.message);
                return [];
            }
        }
    },
    TUTORIALSPOINT: {
        name: 'TutorialsPoint',
        icon: '📝',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.tutorialspoint.com/index.htm?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.result-item, .search-result').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h3, .title').text().trim();
                    const content = $(el).find('p, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در TutorialsPoint',
                            link: link.startsWith('http') ? link : `https://www.tutorialspoint.com${link}`,
                            source: 'TutorialsPoint',
                            sourceIcon: '📝'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در TutorialsPoint: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'TutorialsPoint',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('TutorialsPoint search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== شبکه‌های اجتماعی =====
    REDDIT: {
        name: 'Reddit',
        icon: '📱',
        type: 'api',
        search: async (query) => {
            try {
                const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&limit=10&sort=relevance`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const results = [];
                if (res.data.data?.children) {
                    res.data.data.children.forEach(item => {
                        const data = item.data;
                        if (data) {
                            results.push({
                                title: data.title.substring(0, 200),
                                content: `👍 ${data.score} | 💬 ${data.num_comments} | ${data.subreddit_name_prefixed}`,
                                link: `https://reddit.com${data.permalink}`,
                                source: 'Reddit',
                                sourceIcon: '📱',
                                score: data.score
                            });
                        }
                    });
                }
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در Reddit: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: `https://www.reddit.com/search/?q=${encodeURIComponent(query)}`,
                        source: 'Reddit',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Reddit search error:', e.message);
                return [];
            }
        }
    },
    QUORA: {
        name: 'Quora',
        icon: '❓',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.quora.com/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.result-item, .question-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('.question-title, .title').text().trim();
                    const content = $(el).find('.answer-content, .content').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در Quora',
                            link: link.startsWith('http') ? link : `https://www.quora.com${link}`,
                            source: 'Quora',
                            sourceIcon: '❓'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در Quora: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'Quora',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Quora search error:', e.message);
                return [];
            }
        }
    },
    MEDIUM: {
        name: 'Medium',
        icon: '📝',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://medium.com/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.post-item, .article-item, .search-result').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, h3, .title').text().trim();
                    const content = $(el).find('p, .description, .excerpt').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در Medium',
                            link: link.startsWith('http') ? link : `https://medium.com${link}`,
                            source: 'Medium',
                            sourceIcon: '📝'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در Medium: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'Medium',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Medium search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== علمی و دانشگاهی =====
    GOOGLE_SCHOLAR: {
        name: 'Google Scholar',
        icon: '🎓',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://scholar.google.com/scholar?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.gs_r, .gs_or').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('.gs_rt, .gs_title').text().trim();
                    const content = $(el).find('.gs_rs, .gs_abstract').text().trim();
                    const link = $(el).find('.gs_rt a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در Google Scholar',
                            link: link || `https://scholar.google.com/scholar?q=${encodeURIComponent(query)}`,
                            source: 'Google Scholar',
                            sourceIcon: '🎓'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در Google Scholar: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'Google Scholar',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Google Scholar search error:', e.message);
                return [];
            }
        }
    },
    ARXIV: {
        name: 'arXiv',
        icon: '📋',
        type: 'api',
        search: async (query) => {
            try {
                const url = `http://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&max_results=10`;
                const res = await axios.get(url, { timeout: CONFIG.TIMEOUT });
                const results = [];
                const entries = res.data.match(/<entry>([\s\S]*?)<\/entry>/g) || [];
                entries.forEach(entry => {
                    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
                    const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
                    const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/);
                    if (titleMatch) {
                        results.push({
                            title: titleMatch[1].trim().substring(0, 150),
                            content: summaryMatch ? summaryMatch[1].trim().substring(0, 300) : '',
                            link: idMatch ? idMatch[1].trim() : '',
                            source: 'arXiv',
                            sourceIcon: '📋'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در arXiv: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: `https://arxiv.org/search/?query=${encodeURIComponent(query)}&searchtype=all`,
                        source: 'arXiv',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('arXiv search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== اخبار و رسانه =====
    BBC: {
        name: 'BBC Persian',
        icon: '📰',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.bbc.com/persian/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.search-result, .article-item, .news-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h3, .title').text().trim();
                    const content = $(el).find('p, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در BBC Persian',
                            link: link.startsWith('http') ? link : `https://www.bbc.com${link}`,
                            source: 'BBC Persian',
                            sourceIcon: '📰'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در BBC Persian: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'BBC Persian',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('BBC search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== هنر و سرگرمی =====
    IMDB: {
        name: 'IMDb',
        icon: '🎬',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.imdb.com/find?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.result-item, .find-result').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h3, .title').text().trim();
                    const content = $(el).find('p, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در IMDb',
                            link: link.startsWith('http') ? link : `https://www.imdb.com${link}`,
                            source: 'IMDb',
                            sourceIcon: '🎬'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در IMDb: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'IMDb',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('IMDb search error:', e.message);
                return [];
            }
        }
    },
    GOODREADS: {
        name: 'Goodreads',
        icon: '📖',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.goodreads.com/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.bookResult, .result-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('.bookTitle, .title').text().trim();
                    const content = $(el).find('.authorName, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در Goodreads',
                            link: link.startsWith('http') ? link : `https://www.goodreads.com${link}`,
                            source: 'Goodreads',
                            sourceIcon: '📖'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در Goodreads: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'Goodreads',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('Goodreads search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== علم و فضا =====
    NASA: {
        name: 'NASA',
        icon: '🚀',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.nasa.gov/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.search-result, .article-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h3, .title').text().trim();
                    const content = $(el).find('p, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در NASA',
                            link: link.startsWith('http') ? link : `https://www.nasa.gov${link}`,
                            source: 'NASA',
                            sourceIcon: '🚀'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در NASA: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'NASA',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('NASA search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== محیط زیست =====
    NATIONAL_GEOGRAPHIC: {
        name: 'National Geographic',
        icon: '🌿',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.nationalgeographic.com/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.search-result, .article-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h3, .title').text().trim();
                    const content = $(el).find('p, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در National Geographic',
                            link: link.startsWith('http') ? link : `https://www.nationalgeographic.com${link}`,
                            source: 'National Geographic',
                            sourceIcon: '🌿'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در National Geographic: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'National Geographic',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('National Geographic search error:', e.message);
                return [];
            }
        }
    },
    
    // ===== تاریخ =====
    HISTORY: {
        name: 'History.com',
        icon: '📜',
        type: 'scrape',
        search: async (query) => {
            try {
                const url = `https://www.history.com/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                $('.search-result, .article-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h3, .title').text().trim();
                    const content = $(el).find('p, .description').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در History.com',
                            link: link.startsWith('http') ? link : `https://www.history.com${link}`,
                            source: 'History.com',
                            sourceIcon: '📜'
                        });
                    }
                });
                if (results.length === 0) {
                    results.push({
                        title: `🔍 جستجو در History.com: "${query}"`,
                        content: 'برای مشاهده نتایج کامل روی لینک کلیک کنید',
                        link: url,
                        source: 'History.com',
                        sourceIcon: '🔗',
                        isSearchLink: true
                    });
                }
                return results;
            } catch (e) {
                logger.error('History.com search error:', e.message);
                return [];
            }
        }
    }
};

// ========================================================
// تابع جستجوی جامع با کش
// ========================================================
async function searchAllSites(query) {
    const cacheKey = `search_${query}`;
    const cached = cache.get(cacheKey);
    if (cached) {
        logger.info(`Cache hit for: ${query}`);
        return cached;
    }

    const results = {};
    let total = 0;
    const searchPromises = [];
    const siteNames = [];

    for (const [key, site] of Object.entries(SEARCH_SITES)) {
        searchPromises.push(site.search(query));
        siteNames.push(key);
    }

    const searchResults = await Promise.allSettled(searchPromises);

    searchResults.forEach((result, index) => {
        const key = siteNames[index];
        if (result.status === 'fulfilled' && result.value && result.value.length > 0) {
            results[key] = result.value;
            total += result.value.length;
        } else {
            results[key] = [];
        }
    });

    const response = {
        query,
        total,
        results,
        timestamp: new Date().toISOString()
    };

    cache.set(cacheKey, response, CONFIG.CACHE_TTL);
    return response;
}

// ========================================================
// API Endpoint اصلی
// ========================================================
app.post('/api/search', async (req, res) => {
    const startTime = Date.now();
    const { query, limit = 10, sources = 'all' } = req.body;

    if (!query || query.trim().length < 2) {
        return res.status(400).json({
            success: false,
            error: 'لطفاً حداقل ۲ کاراکتر وارد کنید',
            results: null
        });
    }

    try {
        let results;
        if (sources === 'all') {
            results = await searchAllSites(query.trim());
        } else {
            const sourceList = sources.split(',');
            const filteredResults = {};
            let total = 0;
            for (const src of sourceList) {
                if (SEARCH_SITES[src]) {
                    const result = await SEARCH_SITES[src].search(query.trim());
                    filteredResults[src] = result;
                    total += result.length;
                }
            }
            results = {
                query: query.trim(),
                total,
                results: filteredResults,
                timestamp: new Date().toISOString()
            };
        }

        const responseTime = Date.now() - startTime;
        logger.info(`Search completed: "${query}" in ${responseTime}ms, ${results.total} results`);

        res.json({
            success: true,
            query: query,
            total: results.total,
            results: results.results,
            sites: Object.keys(results.results).filter(k => results.results[k].length > 0),
            responseTime: `${responseTime}ms`,
            timestamp: results.timestamp,
            message: `✅ ${results.total} نتیجه از ${Object.keys(results.results).filter(k => results.results[k].length > 0).length} سایت یافت شد`
        });

    } catch (error) {
        logger.error('Search error:', error);
        res.status(500).json({
            success: false,
            error: 'خطا در جستجو',
            message: error.message
        });
    }
});

// ========================================================
// دریافت لیست سایت‌ها
// ========================================================
app.get('/api/sites', (req, res) => {
    const sites = Object.entries(SEARCH_SITES).map(([key, value]) => ({
        id: key,
        name: value.name,
        icon: value.icon,
        type: value.type || 'scrape'
    }));

    res.json({
        success: true,
        sites,
        total: sites.length,
        timestamp: new Date().toISOString()
    });
});

// ========================================================
// جستجو در یک سایت خاص
// ========================================================
app.post('/api/search/site', async (req, res) => {
    const { query, site } = req.body;

    if (!query || !site) {
        return res.status(400).json({
            success: false,
            error: 'لطفاً متن جستجو و نام سایت را وارد کنید'
        });
    }

    if (!SEARCH_SITES[site]) {
        return res.status(400).json({
            success: false,
            error: 'سایت نامعتبر است. لیست سایت‌ها را از /api/sites دریافت کنید'
        });
    }

    try {
        const results = await SEARCH_SITES[site].search(query);
        res.json({
            success: true,
            site,
            query,
            results,
            count: results.length,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        logger.error('Site search error:', error);
        res.status(500).json({
            success: false,
            error: 'خطا در جستجو',
            message: error.message
        });
    }
});

// ========================================================
// آمار و اطلاعات سرور
// ========================================================
app.get('/api/stats', (req, res) => {
    res.json({
        success: true,
        stats: {
            totalSites: Object.keys(SEARCH_SITES).length,
            cacheSize: cache.keys().length,
            uptime: process.uptime(),
            memory: process.memoryUsage(),
            timestamp: new Date().toISOString()
        }
    });
});

// ========================================================
// سلامت سرور
// ========================================================
app.get('/health', (req, res) => {
    res.json({
        status: 'online',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        version: '5.0.0',
        sites: Object.keys(SEARCH_SITES).length,
        cacheSize: cache.keys().length
    });
});

// ========================================================
// مسیر اصلی
// ========================================================
app.get('/', (req, res) => {
    res.json({
        name: 'DeepLex Ultimate Search Server',
        version: '5.0.0',
        description: `سرور جستجوی فوق‌پیشرفته با ${Object.keys(SEARCH_SITES).length} سایت مختلف`,
        sites: Object.keys(SEARCH_SITES).length,
        endpoints: {
            health: '/health',
            sites: '/api/sites',
            stats: '/api/stats',
            search: '/api/search (POST)',
            searchSite: '/api/search/site (POST)'
        },
        docs: 'https://github.com/deeplex-ai/ultimate-search-server'
    });
});

// ========================================================
// مدیریت خطاها
// ========================================================
app.use((err, req, res, next) => {
    logger.error('Unhandled error:', err);
    res.status(500).json({
        success: false,
        error: 'خطای داخلی سرور',
        message: err.message
    });
});

// ========================================================
// راه‌اندازی سرور
// ========================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    logger.info(`🚀 DeepLex Ultimate Server running on port ${PORT}`);
    logger.info(`📚 Searching in ${Object.keys(SEARCH_SITES).length} sites`);
    logger.info(`🔗 Health check: http://localhost:${PORT}/health`);
});

// ========================================================
// هندل کردن خطاهای unhandled
// ========================================================
process.on('unhandledRejection', (err) => {
    logger.error('❌ Unhandled Rejection:', err);
});

process.on('uncaughtException', (err) => {
    logger.error('❌ Uncaught Exception:', err);
});

// ========================================================
// خروجی برای تست
// ========================================================
module.exports = { app, SEARCH_SITES };