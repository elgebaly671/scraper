const fs = require('fs/promises');
const path = require('path');
const cheerio = require('cheerio');

const TARGET_URL = 'https://books.toscrape.com/';
const CACHE_DIR = path.join(__dirname, '..', 'cache');
const USER_AGENT = 'FlyRankInternship-Abdelrhman/1.0 (+https://github.com/elgebaly671/BE-9)';

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// --- STAGE 1 & 2: Fetching Catalogue Pages ---
async function fetchWithCache(url, pageNum) {
    const CACHE_FILE = path.join(CACHE_DIR, `catalogue-page-${pageNum}.html`);
    await fs.mkdir(CACHE_DIR, { recursive: true });

    try {
        const cachedHtml = await fs.readFile(CACHE_FILE, 'utf-8');
        return { html: cachedHtml, cached: true };
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }

    await delay(500);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(url, {
        method: 'GET',
        headers: { 'user-agent': USER_AGENT },
        signal: controller.signal
    });
    
    clearTimeout(timeoutId);

    if (response.status !== 200) {
        throw new Error(`Failed fetch. Expected status 200, got ${response.status}`);
    }
    
    const html = await response.text();
    await fs.writeFile(CACHE_FILE, html, 'utf-8');

    return { html, cached: false };
}

// --- STAGE 3: Fetching Detail Pages ---
async function fetchDetailWithCache(url) {
    // Create a safe filename from the book's URL (e.g., 'a-light-in-the-attic_1000')
    const urlParts = new URL(url).pathname.split('/');
    const bookSlug = urlParts[urlParts.length - 2]; 
    const CACHE_FILE = path.join(CACHE_DIR, `book-${bookSlug}.html`);
    
    await fs.mkdir(CACHE_DIR, { recursive: true });

    let fetched_at;

    try {
        const stat = await fs.stat(CACHE_FILE);
        const cachedHtml = await fs.readFile(CACHE_FILE, 'utf-8');
        fetched_at = stat.mtime.toISOString(); // Use file creation time for cache provenance
        return { html: cachedHtml, fetched_at };
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }

    await delay(500); // Politeness delay for live requests
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(url, {
        method: 'GET',
        headers: { 'user-agent': USER_AGENT },
        signal: controller.signal
    });
    
    clearTimeout(timeoutId);

    if (response.status !== 200) {
        throw new Error(`Failed fetch for ${url}. Status: ${response.status}`);
    }
    
    const html = await response.text();
    await fs.writeFile(CACHE_FILE, html, 'utf-8');
    
    fetched_at = new Date().toISOString(); // Current time for live fetch
    return { html, fetched_at };
}

// --- MAIN SCRAPER LOGIC ---
async function runCrawler() {
    let currentURL = TARGET_URL;
    let allBookLinks = []; // Now storing objects to keep track of the source_page

    const maxPages = 3;

    // 1. Discover all links (Stage 2)
    for (let i = 1; i <= maxPages; i++) {
        const { html } = await fetchWithCache(currentURL, i);
        const $ = cheerio.load(html);

        $('article.product_pod h3 a').each((_, element) => {
            const relativeUrl = $(element).attr('href');
            const absoluteUrl = new URL(relativeUrl, currentURL).href;
            
            // Store the provenance (where we found this link)
            allBookLinks.push({ 
                url: absoluteUrl, 
                sourcePage: currentURL 
            });
        });

        const nextLink = $(".next a").attr('href');
        if(!nextLink || i === maxPages) break;
        currentURL = new URL(nextLink, currentURL).href;
    }

    // Deduplicate based on URL (Stage 2 requirement)
    const uniqueMap = new Map();
    for (const item of allBookLinks) {
        if (!uniqueMap.has(item.url)) {
            uniqueMap.set(item.url, item);
        }
    }
    const uniqueBooks = Array.from(uniqueMap.values());

    // 2. Extract Raw Records (Stage 3)
    const rawRecords = [];
    let detailPagesCrawled = 0;

    for (const book of uniqueBooks) {
        const { html, fetched_at } = await fetchDetailWithCache(book.url);
        const $ = cheerio.load(html);

        // Aim selectors specifically at the product area, not the whole document
        const productArea = $('.product_main'); 
        
        const title = productArea.find('h1').text().trim();
        const price_text = productArea.find('p.price_color').text().trim();
        
        // Clean up the messy whitespace in the availability text
        const availabilityRaw = productArea.find('p.instock.availability').text();
        const availability_text = availabilityRaw.replace(/\s+/g, ' ').trim();
        
        const ratingClass = productArea.find('.star-rating').attr('class');
        const rating_text = ratingClass ? ratingClass.replace('star-rating', '').trim() : null;

        // Description is outside `.product_main`, so we target its specific ID
        const descriptionText = $('#product_description').next('p').text().trim();
        const description = descriptionText ? descriptionText : null; // Handle missing descriptions safely

        rawRecords.push({
            title,
            product_url: book.url,
            price_text,
            availability_text,
            rating_text,
            description,
            source_page: book.sourcePage,
            fetched_at
        });

        detailPagesCrawled++;
    }

    // 3. Output Checkpoint
    console.log(JSON.stringify(rawRecords[0], null, 2));
    console.log(`detail_pages=${detailPagesCrawled}`);
}

runCrawler();