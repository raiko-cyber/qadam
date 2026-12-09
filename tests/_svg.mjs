import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const p = await b.newPage({ viewport:{width:1400,height:1000} });
await p.goto('file:///C:/Users/raikh/OneDrive/Documenti/qadam-navigation.svg'); await p.waitForTimeout(500);
await p.screenshot({ path: process.argv[2], fullPage:true }); await b.close();