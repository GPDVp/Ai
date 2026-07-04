// ========================================================
// فایل: server.js - سرور پیشرفته جستجو در ۱۰ سایت
// ========================================================

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// ========================================================
// پیکربندی
// ========================================================
const CONFIG = {
    TIMEOUT: 20000,
    MAX_RESULTS: 5,
    USER_AGENT: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
};

// ========================================================
// لیست ۱۰ سایت برای جستجو
// ========================================================
const SEARCH_SITES = {
    // سایت‌های علمی و آموزشی
    WIKIPEDIA: {
        name: 'ویکی‌پدیا',
        icon: '🌍',
        search: async (query) => {
            try {
                const url = `https://fa.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=3`;
                const res = await axios.get(url, { timeout: CONFIG.TIMEOUT });
                if (!res.data.query?.search?.length) return [];
                
                const results = [];
                for (let item of res.data.query.search) {
                    const detailUrl = `https://fa.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=true&explaintext=true&titles=${encodeURIComponent(item.title)}&format=json&origin=*`;
                    const detailRes = await axios.get(detailUrl, { timeout: CONFIG.TIMEOUT });
                    const pages = detailRes.data.query.pages;
                    for (let id in pages) {
                        if (pages[id].extract) {
                            results.push({
                                title: pages[id].title,
                                content: pages[id].extract.substring(0, 500),
                                link: `https://fa.wikipedia.org/wiki/${encodeURIComponent(pages[id].title)}`,
                                source: 'ویکی‌پدیا',
                                sourceIcon: '🌍'
                            });
                        }
                    }
                }
                return results;
            } catch (e) { return []; }
        }
    },
    
    PADRES: {
        name: 'پادرس',
        icon: '📘',
        search: async (query) => {
            try {
                const url = `https://padres.ir/?s=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                
                $('article, .post, .entry, .blog-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, .entry-title, .post-title').text().trim();
                    const content = $(el).find('p, .entry-content, .excerpt').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در سایت پادرس',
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
                return [{
                    title: '🔗 جستجو در پادرس',
                    content: 'برای جستجوی مستقیم در سایت پادرس کلیک کنید',
                    link: `https://padres.ir/?s=${encodeURIComponent(query)}`,
                    source: 'پادرس',
                    sourceIcon: '🔗',
                    isSearchLink: true
                }];
            }
        }
    },
    
    HAMYAR: {
        name: 'همیار',
        icon: '📗',
        search: async (query) => {
            try {
                const url = `https://hamyar.in/?s=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                
                $('article, .post, .entry, .blog-item, .card').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, .entry-title, .post-title, .card-title').text().trim();
                    const content = $(el).find('p, .entry-content, .excerpt, .card-text').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در سایت همیار',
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
                return [{
                    title: '🔗 جستجو در همیار',
                    content: 'برای جستجوی مستقیم در سایت همیار کلیک کنید',
                    link: `https://hamyar.in/?s=${encodeURIComponent(query)}`,
                    source: 'همیار',
                    sourceIcon: '🔗',
                    isSearchLink: true
                }];
            }
        }
    },
    
    GAMA: {
        name: 'گاما',
        icon: '📙',
        search: async (query) => {
            try {
                const url = `https://gama.ir/search?q=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                
                $('.content-item, .search-item, .result-item, .card').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, h3, .title, .content-title').text().trim();
                    const content = $(el).find('p, .description, .summary').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در سایت گاما',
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
            } catch (e) { return []; }
        }
    },
    
    KONKUR: {
        name: 'کنکور',
        icon: '📕',
        search: async (query) => {
            try {
                const url = `https://konkur.in/?s=${encodeURIComponent(query)}`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const $ = cheerio.load(res.data);
                const results = [];
                
                $('article, .post, .entry, .blog-item').each((i, el) => {
                    if (results.length >= CONFIG.MAX_RESULTS) return;
                    const title = $(el).find('h2, .entry-title, .post-title').text().trim();
                    const content = $(el).find('p, .entry-content, .excerpt').text().trim();
                    const link = $(el).find('a').attr('href') || '';
                    if (title && title.length > 3) {
                        results.push({
                            title: title.substring(0, 150),
                            content: content.substring(0, 300) || 'مشاهده در سایت کنکور',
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
            } catch (e) { return []; }
        }
    },
    
    DUCKDUCKGO: {
        name: 'DuckDuckGo',
        icon: '🦆',
        search: async (query) => {
            try {
                const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
                const res = await axios.get(url, { timeout: CONFIG.TIMEOUT });
                const data = res.data;
                const results = [];
                
                if (data.AbstractText) {
                    results.push({
                        title: data.AbstractSource || 'DuckDuckGo',
                        content: data.AbstractText.substring(0, 500),
                        link: data.AbstractURL || `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
                        source: 'DuckDuckGo',
                        sourceIcon: '🦆'
                    });
                }
                
                if (data.RelatedTopics && data.RelatedTopics.length > 0) {
                    data.RelatedTopics.slice(0, 2).forEach(item => {
                        if (item.Text) {
                            results.push({
                                title: item.Text.substring(0, 100),
                                content: item.Text.substring(0, 300),
                                link: item.FirstURL || `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
                                source: 'DuckDuckGo',
                                sourceIcon: '🦆'
                            });
                        }
                    });
                }
                return results;
            } catch (e) { return []; }
        }
    },
    
    STACKOVERFLOW: {
        name: 'Stack Overflow',
        icon: '💻',
        search: async (query) => {
            try {
                const url = `https://api.stackexchange.com/2.3/search?order=desc&sort=relevance&intitle=${encodeURIComponent(query)}&site=stackoverflow`;
                const res = await axios.get(url, { timeout: CONFIG.TIMEOUT });
                const results = [];
                
                if (res.data.items && res.data.items.length > 0) {
                    res.data.items.slice(0, CONFIG.MAX_RESULTS).forEach(item => {
                        results.push({
                            title: item.title.substring(0, 150),
                            content: `پاسخ‌ها: ${item.answer_count} | امتیاز: ${item.score}`,
                            link: item.link,
                            source: 'Stack Overflow',
                            sourceIcon: '💻'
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
            } catch (e) { return []; }
        }
    },
    
    GITHUB: {
        name: 'GitHub',
        icon: '🐙',
        search: async (query) => {
            try {
                const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=5`;
                const res = await axios.get(url, {
                    headers: { 'User-Agent': CONFIG.USER_AGENT },
                    timeout: CONFIG.TIMEOUT
                });
                const results = [];
                
                if (res.data.items && res.data.items.length > 0) {
                    res.data.items.forEach(item => {
                        results.push({
                            title: `${item.full_name}`,
                            content: `${item.description || 'بدون توضیحات'} | ⭐ ${item.stargazers_count} | 🍴 ${item.forks_count}`,
                            link: item.html_url,
                            source: 'GitHub',
                            sourceIcon: '🐙'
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
            } catch (e) { return []; }
        }
    },
    
    REDDIT: {
        name: 'Reddit',
        icon: '📱',
        search: async (query) => {
            try {
                const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&limit=5`;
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
                                title: data.title.substring(0, 150),
                                content: `👍 ${data.score} | 💬 ${data.num_comments} | ${data.subreddit_name_prefixed}`,
                                link: `https://reddit.com${data.permalink}`,
                                source: 'Reddit',
                                sourceIcon: '📱'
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
            } catch (e) { return []; }
        }
    },
    
    MEDIUM: {
        name: 'Medium',
        icon: '📝',
        search: async (query) => {
            try {
                const url = `https://medium.com/search?q=${encodeURIComponent(query)}`;
                // Medium API غیررسمی - فقط لینک جستجو
                return [{
                    title: `🔍 جستجو در Medium: "${query}"`,
                    content: 'برای مشاهده مقالات مرتبط روی لینک کلیک کنید',
                    link: url,
                    source: 'Medium',
                    sourceIcon: '🔗',
                    isSearchLink: true
                }];
            } catch (e) { return []; }
        }
    }
};

// ========================================================
// تابع جستجوی جامع در ۱۰ سایت
// ========================================================
async function searchAllSites(query) {
    const results = {};
    let total = 0;
    
    // جستجوی همزمان در همه سایت‌ها
    const searchPromises = [];
    const siteNames = [];
    
    for (const [key, site] of Object.entries(SEARCH_SITES)) {
        searchPromises.push(site.search(query));
        siteNames.push(key);
    }
    
    const searchResults = await Promise.allSettled(searchPromises);
    
    searchResults.forEach((result, index) => {
        const key = siteNames[index];
        if (result.status === 'fulfilled' && result.value) {
            results[key] = result.value;
            total += result.value.length;
        } else {
            results[key] = [];
        }
    });
    
    return {
        query: query,
        total: total,
        results: results
    };
}

// ========================================================
// API Endpoint اصلی - جستجو در ۱۰ سایت
// ========================================================
app.post('/api/search', async (req, res) => {
    const { query, limit = 5, sources = 'all' } = req.body;
    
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
            // جستجو در همه سایت‌ها
            results = await searchAllSites(query.trim());
        } else {
            // جستجو در سایت‌های مشخص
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
                query: query,
                total: total,
                results: filteredResults
            };
        }
        
        res.json({
            success: true,
            query: query,
            total: results.total,
            results: results.results,
            sites: Object.keys(results.results),
            message: `✅ ${results.total} نتیجه از ${Object.keys(results.results).length} سایت یافت شد`
        });
        
    } catch (error) {
        res.status(500).json({
            success: false,
            error: 'خطا در جستجو',
            message: error.message
        });
    }
});

// ========================================================
// API برای دریافت لیست سایت‌ها
// ========================================================
app.get('/api/sites', (req, res) => {
    const sites = Object.entries(SEARCH_SITES).map(([key, value]) => ({
        id: key,
        name: value.name,
        icon: value.icon
    }));
    
    res.json({
        success: true,
        sites: sites,
        total: sites.length
    });
});

// ========================================================
// API برای جستجو در یک سایت خاص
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
            site: site,
            query: query,
            results: results,
            count: results.length
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: 'خطا در جستجو',
            message: error.message
        });
    }
});

// ========================================================
// سلامت سرور
// ========================================================
app.get('/health', (req, res) => {
    res.json({
        status: 'online',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        version: '3.0.0',
        sites: Object.keys(SEARCH_SITES).length,
        memory: process.memoryUsage()
    });
});

// ========================================================
// مسیر اصلی
// ========================================================
app.get('/', (req, res) => {
    res.json({
        name: 'DeepLex Advanced Search Server',
        version: '3.0.0',
        description: 'سرور جستجوی پیشرفته در ۱۰ سایت مختلف',
        sites: Object.keys(SEARCH_SITES).length,
        endpoints: {
            health: '/health',
            sites: '/api/sites',
            search: '/api/search (POST)',
            searchSite: '/api/search/site (POST)'
        },
        sites_list: Object.entries(SEARCH_SITES).map(([key, value]) => ({
            id: key,
            name: value.name,
            icon: value.icon
        }))
    });
});

// ========================================================
// راه‌اندازی سرور
// ========================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 DeepLex Search Server running on port ${PORT}`);
    console.log(`📚 Searching in ${Object.keys(SEARCH_SITES).length} sites:`);
    Object.entries(SEARCH_SITES).forEach(([key, value]) => {
        console.log(`   ${value.icon} ${value.name}`);
    });
    console.log(`🔗 Health check: http://localhost:${PORT}/health`);
});

// ========================================================
// هندل کردن خطاهای unhandled
// ========================================================
process.on('unhandledRejection', (err) => {
    console.error('❌ Unhandled Rejection:', err);
});

process.on('uncaughtException', (err) => {
    console.error('❌ Uncaught Exception:', err);
});

module.exports = app;