import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import Parser from "rss-parser";
import * as cheerio from "cheerio";

export const maxDuration = 60; // Max duration for Vercel Hobby serverless functions

const HOURS_FRESH = 24;
const MAX_ARTICLES_PER_FEED = 20;

const NITTER_INSTANCES = [
  "nitter.privacydev.net",
  "nitter.poast.org",
  "nitter.woodland.cafe",
  "nitter.1d4.us",
];

const TWITTER_ACCOUNTS = ["AndrewYNg", "ylecun", "sama", "elonmusk"];

const RSS_FEEDS: Record<string, Record<string, string>> = {
  trending: {
    Reuters: "https://www.reutersagency.com/feed/?best-topics=top-news&post_type=best",
    "AP News": "https://feedx.net/rss/apnews.xml",
    BBC: "http://feeds.bbci.co.uk/news/rss.xml",
    Bloomberg: "https://feeds.bloomberg.com/news.rss",
    CNN: "http://rss.cnn.com/rss/cnn_topstories.rss",
    CNBC: "https://www.cnbc.com/id/100003114/device/rss/rss.html",
    "The Guardian": "https://www.theguardian.com/international/rss",
    NPR: "https://feeds.npr.org/1001/rss.xml",
  },
  tech_ai: {
    TechCrunch: "https://techcrunch.com/feed/",
    "The Verge": "https://www.theverge.com/rss/index.xml",
    "Ars Technica": "https://feeds.arstechnica.com/arstechnica/index",
    Wired: "https://www.wired.com/feed/rss",
    "MIT Technology Review": "https://www.technologyreview.com/feed/",
    VentureBeat: "https://venturebeat.com/feed/",
    "OpenAI Blog": "https://openai.com/news/rss.xml",
    Anthropic: "https://www.anthropic.com/rss.xml",
    "Google DeepMind": "https://deepmind.google/blog/rss.xml",
    "NVIDIA Newsroom": "https://nvidianews.nvidia.com/rss",
  },
  pakistan_news: {
    Dawn: "https://www.dawn.com/feeds/home",
    "Geo News": "https://www.geo.tv/rss/1/1",
    "ARY News": "https://arynews.tv/feed/",
    "Express Tribune": "https://tribune.com.pk/feed/home",
    "Business Recorder": "https://www.brecorder.com/feeds/latest-news",
    "The News International": "https://www.thenews.com.pk/rss/1/1",
    "Profit by Pakistan Today": "https://profit.pakistantoday.com.pk/feed/",
    "Radio Pakistan": "https://www.radio.gov.pk/rss/news",
  },
  global_news: {
    Reuters: "https://www.reutersagency.com/feed/?best-topics=world-news&post_type=best",
    BBC: "http://feeds.bbci.co.uk/news/world/rss.xml",
    AP: "https://feedx.net/rss/apnews.xml",
    "Al Jazeera English": "https://www.aljazeera.com/xml/rss/all.xml",
    "Financial Times": "https://www.ft.com/world?format=rss",
    "The Economist": "https://www.economist.com/international/rss.xml",
    "The New York Times": "https://rss.nytimes.com/services/xml/rss/nyt/World.xml",
    "The Washington Post": "https://feeds.washingtonpost.com/rss/world",
  },
  markets_world: {
    Bloomberg: "https://feeds.bloomberg.com/markets/news.rss",
    CNBC: "https://www.cnbc.com/id/10000664/device/rss/rss.html",
    "Yahoo Finance": "https://finance.yahoo.com/news/rssindex",
    "Financial Times": "https://www.ft.com/markets?format=rss",
    "Wall Street Journal": "https://feeds.a.dj.com/rss/RSSMarketsMain.xml",
    MarketWatch: "https://feeds.content.dowjones.io/public/rss/mw_topstories",
    "Investing.com": "https://www.investing.com/rss/news.rss",
    "CoinDesk (Crypto)": "https://www.coindesk.com/arc/outboundfeeds/rss/",
  },
  sports: {
    ESPN: "https://www.espn.com/espn/rss/news",
    "BBC Sport": "http://feeds.bbci.co.uk/sport/rss.xml",
    "Sky Sports": "https://www.skysports.com/rss/12040",
    Cricbuzz: "https://www.cricbuzz.com/rss/cb-plus-news",
    "ESPN Cricinfo": "https://www.espncricinfo.com/rss/content/story/news.xml",
    "Formula1.com": "https://www.formula1.com/content/fom-website/en/latest/all.xml",
    "NBA.com": "https://www.nba.com/rss/nba_news.rss",
    FIFA: "https://www.fifa.com/rss/news.xml",
  },
  movies_entertainment: {
    Variety: "https://variety.com/feed/",
    Deadline: "https://deadline.com/feed/",
    "Hollywood Reporter": "https://www.hollywoodreporter.com/feed/",
    IGN: "https://feeds.ign.com/ign/all",
    "Rotten Tomatoes": "https://editorial.rottentomatoes.com/feed/",
    "IMDb News": "https://rss.imdb.com/news/",
    "Entertainment Weekly": "https://ew.com/feed/",
  },
};

interface CustomFeedItem {
  title?: string;
  link?: string;
  pubDate?: string;
  isoDate?: string;
  contentSnippet?: string;
  summary?: string;
  description?: string;
  content?: string;
  "content:encoded"?: string;
  "media:content"?:
    | { $: { url: string; width?: string } }
    | Array<{ $: { url: string; width?: string } }>;
  "media:thumbnail"?: { $: { url: string } } | Array<{ $: { url: string } }>;
  enclosure?: { url: string; type?: string };
}

interface Article {
  source: string;
  title: string;
  summary: string;
  link: string;
  imageUrl: string;
  formatted: string;
}

interface BulletItem {
  headline: string;
  body: string;
  source: string;
  link: string;
  imageUrl: string;
}

interface DigestSection {
  id: string;
  title: string;
  icon: string;
  bullets: BulletItem[];
}

// Global in-memory cache for Vercel serverless instances
let cachedDigestResponse: any = null;
let cachedTimestamp: number = 0;
const CACHE_DURATION_MS = 60 * 60 * 1000; // 1 hour

async function fetchWithTimeout(url: string, timeoutMs = 4000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "MorningDigest/1.0" },
      signal: controller.signal,
    });
    clearTimeout(id);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    clearTimeout(id);
    return null;
  }
}

async function findNitterInstance(): Promise<string | null> {
  const checks = NITTER_INSTANCES.map(async (inst) => {
    const text = await fetchWithTimeout(`https://${inst}/`, 2500);
    return text ? inst : null;
  });
  const results = await Promise.all(checks);
  return results.find((r) => r !== null) || null;
}

function normalizeTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function upgradeImageUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  let url = rawUrl.trim();

  // Decode HTML entities if needed (e.g. &amp;)
  url = url.replace(/&amp;/g, "&");

  // 1. YouTube / Vimeo thumbnails
  if (url.includes("ytimg.com") || url.includes("img.youtube.com")) {
    url = url.replace(
      /\/default\.jpg|\/hqdefault\.jpg|\/mqdefault\.jpg|\/sddefault\.jpg/i,
      "/maxresdefault.jpg"
    );
  }

  // 2. NYT image size upgrades
  if (url.includes("nytimes.com") || url.includes("nyt.com")) {
    url = url.replace(/thumbStandard|thumbLarge|mediumThreeByTwo210|mediumThreeByTwo440/gi, "superJumbo");
  }

  // 3. BBC image size upgrades
  if (url.includes("bbci.co.uk") || url.includes("bbc.com")) {
    url = url.replace(/\/news\/\d+/gi, "/news/1024");
    url = url.replace(/\/\d{2,4}\/cpsprodpb/gi, "/1024/cpsprodpb");
  }

  // 4. WordPress / Jetpack image dimensions in filename (e.g., photo-150x150.jpg or photo-300x200.jpg)
  url = url.replace(/-\d{2,4}x\d{2,4}\.(jpg|jpeg|png|webp|gif)/i, ".$1");

  // 5. Query string dimension parameters (?w=150, ?resize=100,100, ?fit=150,150, ?s=150, ?width=150)
  url = url.replace(/([?&])w=\d+/gi, "$1w=1200");
  url = url.replace(/([?&])width=\d+/gi, "$1width=1200");
  url = url.replace(/([?&])resize=\d+(%2C|,)\d+/gi, "$1resize=1200%2C800");
  url = url.replace(/([?&])fit=\d+(%2C|,)\d+/gi, "$1fit=1200%2C800");
  url = url.replace(/([?&])quality=\d+/gi, "$1quality=95");
  url = url.replace(/([?&])max_width=\d+/gi, "$1max_width=1200");

  // 6. Reuters / BBC / Guardian / Yahoo / Al Jazeera CDN size replacements
  url = url.replace(/\/size\/\d+/gi, "/size/1200");
  url = url.replace(/_150x150\./gi, "_1200x800.");
  url = url.replace(/_300x200\./gi, "_1200x800.");
  url = url.replace(/\/w-\d+\//gi, "/w-1200/");

  return url;
}

function extractImage(item: CustomFeedItem): string {
  let imgUrl = "";

  // 1. enclosure (often full-resolution attachment)
  if (
    item.enclosure &&
    item.enclosure.url &&
    (item.enclosure.type?.startsWith("image/") ||
      item.enclosure.url.match(/\.(jpg|jpeg|png|webp)/i))
  ) {
    imgUrl = item.enclosure.url;
  }

  // 2. media:content (select largest width if available)
  if (!imgUrl && item["media:content"]) {
    const mcList = Array.isArray(item["media:content"])
      ? item["media:content"]
      : [item["media:content"]];

    let bestUrl = "";
    let maxW = 0;
    for (const mc of mcList) {
      if (mc && mc.$ && mc.$.url) {
        const w = parseInt(mc.$.width || "0", 10);
        if (w > maxW || !bestUrl) {
          maxW = w;
          bestUrl = mc.$.url;
        }
      }
    }
    if (bestUrl) imgUrl = bestUrl;
  }

  // 3. media:thumbnail
  if (!imgUrl && item["media:thumbnail"]) {
    const mt = Array.isArray(item["media:thumbnail"])
      ? item["media:thumbnail"][0]
      : item["media:thumbnail"];
    if (mt && mt.$ && mt.$.url) imgUrl = mt.$.url;
  }

  // 4. cheerio parse html from summary, description, or content:encoded
  if (!imgUrl) {
    const rawHtml =
      (item["content:encoded"] || "") +
      " " +
      (item.summary || "") +
      " " +
      (item.description || "") +
      " " +
      (item.content || "");

    if (rawHtml.trim()) {
      const $ = cheerio.load(rawHtml);
      const imgs = $("img");
      for (let i = 0; i < imgs.length; i++) {
        const el = $(imgs[i]);
        let src = el.attr("src") || el.attr("data-src") || el.attr("data-original");
        const srcset = el.attr("srcset") || el.attr("data-srcset");
        if (srcset) {
          const parts = srcset.split(",").map((s) => s.trim().split(/\s+/));
          if (parts.length > 0 && parts[parts.length - 1][0]) {
            src = parts[parts.length - 1][0];
          }
        }
        if (
          src &&
          src.startsWith("http") &&
          !src.toLowerCase().includes("pixel") &&
          !src.toLowerCase().includes("tracker") &&
          !src.toLowerCase().includes("feedburner") &&
          !src.toLowerCase().includes("spacer") &&
          !src.toLowerCase().includes("logo") &&
          !src.toLowerCase().includes("icon")
        ) {
          imgUrl = src;
          break;
        }
      }
    }
  }

  return upgradeImageUrl(imgUrl);
}

function cleanText(raw: string, maxLen = 280): string {
  if (!raw) return "";
  const $ = cheerio.load(raw);
  let text = $.text().replace(/\s+/g, " ").trim();

  // Strip zalgo characters / combining unicode marks (diacritics overload)
  text = text.replace(/[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g, "");

  if (text.length > maxLen) {
    text = text.substring(0, maxLen - 3).trim() + "...";
  }
  return text;
}

function isRecent(item: CustomFeedItem): boolean {
  const dateStr = item.isoDate || item.pubDate;
  if (!dateStr) return true;
  const itemTs = new Date(dateStr).getTime();
  if (isNaN(itemTs)) return true;
  const nowTs = Date.now();
  return nowTs - itemTs <= HOURS_FRESH * 3600 * 1000;
}

async function fetchArticles() {
  const parser = new Parser<Record<string, any>, CustomFeedItem>({
    customFields: {
      item: ["media:content", "media:thumbnail", "enclosure", "summary", "content:encoded"],
    },
  });

  const allCategories = { ...RSS_FEEDS };
  const workingNitter = await findNitterInstance();
  if (workingNitter) {
    allCategories.trending = {
      ...allCategories.trending,
      ...Object.fromEntries(
        TWITTER_ACCOUNTS.map((acc) => [
          `X (@${acc})`,
          `https://${workingNitter}/${acc}/rss`,
        ])
      ),
    };
  }

  const fetchedByCategory: Record<string, Article[]> = {};
  const seenTitles = new Set<string>();
  let totalArticles = 0;

  for (const [catName, feeds] of Object.entries(allCategories)) {
    const catArticles: Article[] = [];
    const feedEntries = Object.entries(feeds);

    const promises = feedEntries.map(async ([sourceName, feedUrl]) => {
      const xmlText = await fetchWithTimeout(feedUrl, 4500);
      if (!xmlText) return [];
      try {
        const feed = await parser.parseString(xmlText);
        return (feed.items || []).slice(0, MAX_ARTICLES_PER_FEED).map((item) => ({
          source: sourceName,
          feedUrl,
          item,
        }));
      } catch {
        return [];
      }
    });

    const results = await Promise.all(promises);
    const flatItems = results.flat();

    for (const { source, feedUrl, item } of flatItems) {
      const title = (item.title || "").trim();
      if (!title) continue;

      const norm = normalizeTitle(title);
      if (seenTitles.has(norm)) continue;
      if (!isRecent(item)) continue;

      seenTitles.add(norm);

      const maxLen = feedUrl.includes("reddit.com") ? 150 : 280;
      const rawSummary = item.summary || item.description || item.contentSnippet || "";
      const summary = cleanText(rawSummary, maxLen);
      const imageUrl = extractImage(item);

      catArticles.push({
        source,
        title,
        summary,
        link: item.link || "",
        imageUrl,
        formatted: `[${source}] ${title}: ${summary}`,
      });
    }

    fetchedByCategory[catName] = catArticles;
    totalArticles += catArticles.length;
  }

  return { fetchedByCategory, totalArticles };
}

function buildPrompt(articlesByCategory: Record<string, Article[]>, todayStr: string) {
  const blocks: string[] = [];
  for (const [catName, articles] of Object.entries(articlesByCategory)) {
    blocks.push(`=== CATEGORY: ${catName.toUpperCase()} ===`);
    for (const art of articles) {
      blocks.push(art.formatted);
    }
    blocks.push("\n");
  }

  return `You are an elite newsletter curator writing in the distinct style of Superhuman AI and The Rundown AI.
Synthesize the provided raw news articles into a comprehensive morning briefing.

CRITICAL RULES FOR QUANTITY AND SOURCES:
1. "Top 10 Trending News": Provide EXACTLY 10 top viral and trending news items at the very beginning.
2. "Top 10 Pakistan News": Provide EXACTLY 10 top news stories from Pakistan sources.
3. "Top 10 Global News": Provide EXACTLY 10 top global news stories from international sources.
4. For ALL OTHER sections ("Tech & AI", "Markets & Economy", "Sports Headlines", "Movies & Entertainment"): Provide up to 50 comprehensive, detailed bullet items per section covering all available news events.
5. Include ONLY authentic news stories from the provided raw articles. Never invent fake stories or AI images.
6. Every bullet must explain WHAT happened + WHY it matters in 1-2 concise sentences.
7. Append "(via Source Name)" at the exact end of every bullet point.
8. Use the EXACT section headers below with zero alterations.

REQUIRED SECTION HEADERS (Use EXACTLY as written):
## 🌅 Good Morning — ${todayStr} + one sentence naming the biggest story
## 🔥 Top 10 Trending News — EXACTLY 10 top trending news stories
## 🤖 Tech & AI — Up to 50 significant AI and technology stories
## Top 10 Pakistan News — EXACTLY 10 top news stories from Pakistan
## 🌍 Top 10 Global News — EXACTLY 10 top global news stories
## 📈 Markets & Economy — Up to 50 market moves, economy, and business stories
## ⚽ Sports Headlines — Up to 50 top sports scores, transfers, and headlines
## 🎬 Movies & Entertainment — Up to 50 newly released and upcoming movie news

RAW ARTICLES TO SYNTHESIZE:
${blocks.join("\n")}`;
}

async function callGemini(prompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not configured.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const models = ["gemini-2.0-flash", "gemini-2.0-flash-lite", "gemini-2.5-flash", "gemini-2.5-pro"];

  let lastError: any = null;
  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
      });
      if (response && response.text) {
        return response.text;
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(`All Gemini models failed: ${lastError?.message || lastError}`);
}

function parseMarkdownToSections(
  md: string,
  articlesByCategory: Record<string, Article[]>
) {
  const lines = md.split("\n");
  let goodMorningText = "";
  const trendingBullets: string[] = [];
  const techBullets: string[] = [];
  const pakistanBullets: string[] = [];
  const globalBullets: string[] = [];
  const marketsBullets: string[] = [];
  const sportsBullets: string[] = [];
  const moviesBullets: string[] = [];

  let currentSection:
    | "gm"
    | "trending"
    | "tech"
    | "pakistan"
    | "global"
    | "markets"
    | "sports"
    | "movies"
    | null = null;

  for (const line of lines) {
    const stripped = line.trim();
    if (!stripped) continue;

    if (stripped.startsWith("##")) {
      if (stripped.includes("Good Morning")) {
        currentSection = "gm";
        let gm = stripped.replace(/^##\s*🌅?\s*Good Morning\s*[\u2014—\-]?\s*/i, "");
        gm = gm.replace(/^[A-Z][a-z]+\s+\d{1,2},\s+\d{4}\s*[\u2014—+\-]?\s*/, "").trim();
        goodMorningText = gm;
      } else if (stripped.includes("Trending News") || stripped.includes("Trending Today")) {
        currentSection = "trending";
      } else if (stripped.includes("Tech & AI")) {
        currentSection = "tech";
      } else if (stripped.includes("Pakistan")) {
        currentSection = "pakistan";
      } else if (stripped.includes("Global")) {
        currentSection = "global";
      } else if (stripped.includes("Markets")) {
        currentSection = "markets";
      } else if (stripped.includes("Sports")) {
        currentSection = "sports";
      } else if (stripped.includes("Movies")) {
        currentSection = "movies";
      } else {
        currentSection = null;
      }
      continue;
    }

    if (currentSection === "gm") {
      goodMorningText = (goodMorningText + " " + stripped).trim();
    } else if (currentSection === "trending" && stripped.match(/^[-*•>]/)) {
      trendingBullets.push(stripped);
    } else if (currentSection === "tech" && stripped.match(/^[-*•>]/)) {
      techBullets.push(stripped);
    } else if (currentSection === "pakistan" && stripped.match(/^[-*•>]/)) {
      pakistanBullets.push(stripped);
    } else if (currentSection === "global" && stripped.match(/^[-*•>]/)) {
      globalBullets.push(stripped);
    } else if (currentSection === "markets" && stripped.match(/^[-*•>]/)) {
      marketsBullets.push(stripped);
    } else if (currentSection === "sports" && stripped.match(/^[-*•>]/)) {
      sportsBullets.push(stripped);
    } else if (currentSection === "movies" && stripped.match(/^[-*•>]/)) {
      moviesBullets.push(stripped);
    }
  }

  const findArticleDetails = (sourceName: string, headlineText: string, bodyText: string = "") => {
    if (!sourceName && !headlineText && !bodyText) return { imageUrl: "", link: "" };
    const cleanSrc = (sourceName || "").toLowerCase().replace("r/", "").replace("@", "");
    const cleanHead = (headlineText || "").toLowerCase();
    const cleanBody = (bodyText || "").toLowerCase();

    const headWords = cleanHead.split(/\s+/).filter((w) => w.length > 3);
    const bodyWords = cleanBody.split(/\s+/).filter((w) => w.length > 3);

    let bestMatch: { art: Article; score: number } | null = null;

    for (const articles of Object.values(articlesByCategory)) {
      for (const art of articles) {
        const artTitle = art.title.toLowerCase();
        const artSrc = art.source.toLowerCase().replace("r/", "").replace("@", "");
        const srcMatches = cleanSrc && (cleanSrc.includes(artSrc) || artSrc.includes(cleanSrc));

        let score = 0;

        // Exact substring matches
        if (cleanHead && artTitle.includes(cleanHead.slice(0, 20))) score += 50;
        if (cleanHead && cleanHead.includes(artTitle.slice(0, 20))) score += 40;

        for (const word of headWords) {
          if (artTitle.includes(word)) score += 10;
        }
        for (const word of bodyWords) {
          if (artTitle.includes(word)) score += 3;
        }

        if (srcMatches) score += 5;
        if (art.imageUrl) score += 10; // Prioritize articles that actually have a high-res image

        if (score > 18 && (!bestMatch || score > bestMatch.score)) {
          bestMatch = { art, score };
        }
      }
    }

    if (bestMatch && bestMatch.art) {
      return { imageUrl: bestMatch.art.imageUrl || "", link: bestMatch.art.link || "" };
    }

    // Fallback: match by source article that has a valid image
    if (cleanSrc) {
      for (const articles of Object.values(articlesByCategory)) {
        for (const art of articles) {
          const artSrc = art.source.toLowerCase().replace("r/", "").replace("@", "");
          if ((cleanSrc.includes(artSrc) || artSrc.includes(cleanSrc)) && art.imageUrl) {
            return { imageUrl: art.imageUrl, link: art.link || "" };
          }
        }
      }
    }

    return { imageUrl: "", link: "" };
  };

  const parseBullet = (bRaw: string): BulletItem => {
    let text = bRaw.replace(/^[-*•>]\s*/, "").trim();

    // Clean zalgo combining marks if any leaked into Gemini output
    text = text.replace(/[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g, "");

    let source = "";
    const srcMatch = text.match(/\(via\s+([^)]+)\)/i);
    if (srcMatch) {
      source = srcMatch[1].trim();
      text = text.substring(0, srcMatch.index).trim();
    }

    let headline = "";
    let body = "";
    const hlMatch = text.match(/^\*\*(.*?)\*\*:?\s*/);
    if (hlMatch) {
      headline = hlMatch[1].trim().replace(/[*:]+$/, "");
      body = text.substring(hlMatch[0].length).trim();
    } else {
      const parts = text.split(/[:\u2014—]\s*/);
      if (parts.length >= 2 && parts[0].length < 80) {
        headline = parts[0].trim().replace(/[*:]+$/, "");
        body = parts.slice(1).join(": ").trim();
      } else {
        headline = "";
        body = text;
      }
    }

    const { imageUrl, link } = findArticleDetails(source, headline, body);
    return { headline, body, source, link, imageUrl };
  };

  const selectBullets = (rawList: string[], limit: number): BulletItem[] => {
    const parsed = rawList.map(parseBullet);
    const withImages = parsed.filter((b) => !!b.imageUrl && b.imageUrl.trim() !== "");
    const withoutImages = parsed.filter((b) => !b.imageUrl || b.imageUrl.trim() === "");
    const combined = [...withImages, ...withoutImages];
    return combined.slice(0, limit);
  };

  const sections: DigestSection[] = [
    {
      id: "trending",
      title: "Top 10 Trending News",
      icon: "🔥",
      bullets: selectBullets(trendingBullets, 10),
    },
    {
      id: "tech",
      title: "Tech & AI",
      icon: "🤖",
      bullets: selectBullets(techBullets, 50),
    },
    {
      id: "pakistan",
      title: "Top 10 Pakistan News",
      icon: "🇵🇰",
      bullets: selectBullets(pakistanBullets, 10),
    },
    {
      id: "global",
      title: "Top 10 Global News",
      icon: "🌍",
      bullets: selectBullets(globalBullets, 10),
    },
    {
      id: "markets",
      title: "Markets & Economy",
      icon: "📈",
      bullets: selectBullets(marketsBullets, 50),
    },
    {
      id: "sports",
      title: "Sports Headlines",
      icon: "⚽",
      bullets: selectBullets(sportsBullets, 50),
    },
    {
      id: "movies",
      title: "Movies & Entertainment",
      icon: "🎬",
      bullets: selectBullets(moviesBullets, 50),
    },
  ];

  return { goodMorningText, sections: sections.filter((s) => s.bullets.length > 0) };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get("refresh") === "true";

  const now = Date.now();
  if (
    !forceRefresh &&
    cachedDigestResponse &&
    now - cachedTimestamp < CACHE_DURATION_MS
  ) {
    return NextResponse.json({
      ...cachedDigestResponse,
      cached: true,
      cacheAgeMinutes: Math.floor((now - cachedTimestamp) / 60000),
    });
  }

  try {
    const todayStr = new Date().toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });

    const { fetchedByCategory, totalArticles } = await fetchArticles();
    if (totalArticles === 0) {
      return NextResponse.json(
        { error: "No fresh articles found in the last 24 hours." },
        { status: 404 }
      );
    }

    let goodMorningText = "";
    let sections: DigestSection[] = [];
    let markdown = "";

    try {
      const prompt = buildPrompt(fetchedByCategory, todayStr);
      markdown = await callGemini(prompt);
      const parsed = parseMarkdownToSections(markdown, fetchedByCategory);
      goodMorningText = parsed.goodMorningText;
      sections = parsed.sections;
    } catch (geminiError: any) {
      console.warn("Gemini API call failed, using RSS fallback briefing:", geminiError?.message);

      // Fallback briefing directly from top fresh articles
      goodMorningText = `Here is your morning executive brief synthesized from top real-time news feeds across tech, global markets, and trending discussions.`;

      const createCategoryBullets = (arts: Article[], limit = 50): BulletItem[] => {
        return (arts || [])
          .filter((art) => !!art.imageUrl && art.imageUrl.trim() !== "")
          .slice(0, limit)
          .map((art) => ({
            headline: art.title,
            body: art.summary || art.title,
            source: art.source,
            link: art.link,
            imageUrl: art.imageUrl,
          }));
      };

      sections = [
        {
          id: "trending",
          title: "Top 10 Trending News",
          icon: "🔥",
          bullets: createCategoryBullets(fetchedByCategory["trending"], 10),
        },
        {
          id: "tech",
          title: "Tech & AI",
          icon: "🤖",
          bullets: createCategoryBullets(fetchedByCategory["tech_ai"], 50),
        },
        {
          id: "pakistan",
          title: "Top 10 Pakistan News",
          icon: "📰",
          bullets: createCategoryBullets(fetchedByCategory["pakistan_news"], 10),
        },
        {
          id: "global",
          title: "Top 10 Global News",
          icon: "🌍",
          bullets: createCategoryBullets(fetchedByCategory["global_news"], 10),
        },
        {
          id: "markets",
          title: "Markets & Economy",
          icon: "📈",
          bullets: createCategoryBullets(fetchedByCategory["markets_world"], 50),
        },
        {
          id: "sports",
          title: "Sports Headlines",
          icon: "⚽",
          bullets: createCategoryBullets(fetchedByCategory["sports"], 50),
        },
        {
          id: "movies",
          title: "Movies & Entertainment",
          icon: "🎬",
          bullets: createCategoryBullets(fetchedByCategory["movies_entertainment"], 50),
        },
      ].filter((s) => s.bullets.length > 0);
    }

    const responseData = {
      date: todayStr,
      goodMorning: goodMorningText,
      sections,
      stats: {
        totalArticles,
        categories: Object.fromEntries(
          Object.entries(fetchedByCategory).map(([k, v]) => [k, v.length])
        ),
      },
      markdown,
      cachedAt: new Date().toISOString(),
    };

    cachedDigestResponse = responseData;
    cachedTimestamp = Date.now();

    return NextResponse.json({
      ...responseData,
      cached: false,
    });
  } catch (error: any) {
    console.error("Digest API error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to generate morning digest." },
      { status: 500 }
    );
  }
}
