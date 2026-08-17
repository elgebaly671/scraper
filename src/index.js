/**
 * So we need to first check if we have cacehd data for the page we are requesting, if found then read it
 * Otherwise, we create a folder called cache, fetch the desired page, write the page content to an html file and store that file into the cache directory
 * So we need to read/write from files and directories: which is done through the fs and path libraries 
 * we also need to fetch data from servers which can be doen through the fetch API
 */
const fs = require('fs/promises');
const path = require('path')
const cheerio = require('cheerio')

const TARGET_URL = 'https://books.toscrape.com/';
const CACHE_DIR = path.join(__dirname, '..', 'cache');

const USER_AGENT = 'FlyRankInternship-Abdelrhman/1.0 (+https://github.com/elgebaly671/BE-9)'


const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms))

async function fetchWithCache(url, pageNum) {
    try {
        //check if there is a cache for the page
        try {
            const CACHE_FILE = path.join(CACHE_DIR, `catalogue-page-${pageNum}.html`)
            await fs.mkdir(CACHE_DIR, { recursive: true });

            try {
                const cachedHtml = await fs.readFile(CACHE_FILE, 'utf-8');
                return { html: cachedHtml, cached: true }
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    throw error;
                }
            }

            await delay(500);

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000);

            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'user-agent': USER_AGENT
                }
            })
            clearTimeout(timeoutId);

            if (response.status !== 200) {
                throw new Error(`Failed fetch. Expected status 200, got ${response.status}`);
            }
            const html = await response.text();
            await fs.writeFile(CACHE_FILE, html, 'utf-8')

            return { html, cached: false };
        } catch (error) {

        }
    } catch (error) {

    }
}

async function runCrawler() {
    let currentURL = TARGET_URL;
    let allBookLinks = [];
    let pagesCrawled = 0;
    const maxPages = 3;

    for (let i = 1; i <= maxPages; i++) {
        const { html, cached } = await fetchWithCache(currentURL, i);
        pagesCrawled++;
        console.log(html)
        const $ = await cheerio.load(html);

        $('article.product_pod h3 a').each((_, element)=>{
            const relativeUrl = $(element).attr('href');
            const absoluteUrl = new URL(relativeUrl, currentURL).href;
            allBookLinks.push(absoluteUrl);
        });

        const nextLink = $(".next a").attr('href');

        if(!nextLink || i === maxPages){
            break;
        }
        currentURL = new URL(nextLink, currentURL).href;
    }
    const discovered = allBookLinks.length
    const uniqueURLS = [...new Set(allBookLinks)].length

    console.log(`catalogue_pages=${pagesCrawled}, discovered=${discovered}, unique_urls=${uniqueURLS}`);
}

runCrawler()