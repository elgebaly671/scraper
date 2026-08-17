/**
 * So we need to first check if we have cacehd data for the page we are requesting, if found then read it
 * Otherwise, we create a folder called cache, fetch the desired page, write the page content to an html file and store that file into the cache directory
 * So we need to read/write from files and directories: which is done through the fs and path libraries 
 * we also need to fetch data from servers which can be doen through the fetch API
 */
const fs = require('fs/promises'); 
const path = require('path')


const TARGET_URL = 'https://books.toscrape.com/';
const CACHE_DIR = path.join(__dirname,'..','cache');
const CACHE_FILE = path.join(CACHE_DIR, 'catalogue-page-1.html')
const USER_AGENT = 'FlyRankInternship-Abdelrhman/1.0 (+https://github.com/elgebaly671/BE-9)'

async function fetchAndCache() {
    try {
        await fs.mkdir(CACHE_DIR, {recursive: true});
        try {
            const cachedHtml = await fs.readFile(CACHE_FILE, 'utf-8');
            console.log('cache hit');
            return;
        } catch (error) {
            if(error.code !== 'ENOENT') throw error;
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(()=> controller.abort(), 5000)

        const response = await fetch(TARGET_URL, {
            headers:{
                'User-Agent': USER_AGENT
            },
            signal: controller.signal
        })

        clearTimeout(timeoutId);

        if(response.status !== 200){
            throw new Error(`Got a status ${response.status}`)
        }
        const html = await response.text()
        await fs.writeFile(CACHE_FILE, html, 'utf-8');

    } catch (error) {
        if(error.name === "AbortError"){
            console.error('request timeout')
        }else{
            console.error(error.message)
        }
    }
}

fetchAndCache()