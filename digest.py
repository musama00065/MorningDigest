#!/usr/bin/env python3
"""
Morning Digest — Automated News Briefing & Email Dispatcher
Fetches RSS feeds, synthesizes news with Gemini AI, and sends an HTML digest via Gmail SMTP.
"""

import os
import re
import sys
import time
import calendar
import html
import smtplib
import urllib.request
import urllib.parse
import socket
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import feedparser
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from google import genai
from google.genai import errors

# Load environment variables
load_dotenv()

# Set global socket timeout to 5 seconds to prevent hanging feeds
socket.setdefaulttimeout(5)

# --- 1. CONSTANTS ---
HOURS_FRESH = 24
MAX_ARTICLES_PER_FEED = 8

NITTER_INSTANCES = [
    "nitter.privacydev.net",
    "nitter.poast.org",
    "nitter.woodland.cafe",
    "nitter.1d4.us",
]

TWITTER_ACCOUNTS = ["AndrewYNg", "ylecun", "sama", "elonmusk"]

RSS_FEEDS = {
    "trending": {
        "Reuters": "https://www.reutersagency.com/feed/?best-topics=top-news&post_type=best",
        "AP News": "https://feedx.net/rss/apnews.xml",
        "BBC": "http://feeds.bbci.co.uk/news/rss.xml",
        "Bloomberg": "https://feeds.bloomberg.com/news.rss",
        "CNN": "http://rss.cnn.com/rss/cnn_topstories.rss",
        "CNBC": "https://www.cnbc.com/id/100003114/device/rss/rss.html",
        "The Guardian": "https://www.theguardian.com/international/rss",
        "NPR": "https://feeds.npr.org/1001/rss.xml",
    },
    "tech_ai": {
        "TechCrunch": "https://techcrunch.com/feed/",
        "The Verge": "https://www.theverge.com/rss/index.xml",
        "Ars Technica": "https://feeds.arstechnica.com/arstechnica/index",
        "Wired": "https://www.wired.com/feed/rss",
        "MIT Technology Review": "https://www.technologyreview.com/feed/",
        "VentureBeat": "https://venturebeat.com/feed/",
        "OpenAI Blog": "https://openai.com/news/rss.xml",
        "Anthropic": "https://www.anthropic.com/rss.xml",
        "Google DeepMind": "https://deepmind.google/blog/rss.xml",
        "NVIDIA Newsroom": "https://nvidianews.nvidia.com/rss",
    },
    "pakistan_news": {
        "Dawn": "https://www.dawn.com/feeds/home",
        "Geo News": "https://www.geo.tv/rss/1/1",
        "ARY News": "https://arynews.tv/feed/",
        "Express Tribune": "https://tribune.com.pk/feed/home",
        "Business Recorder": "https://www.brecorder.com/feeds/latest-news",
        "The News International": "https://www.thenews.com.pk/rss/1/1",
        "Profit by Pakistan Today": "https://profit.pakistantoday.com.pk/feed/",
        "Radio Pakistan": "https://www.radio.gov.pk/rss/news",
    },
    "global_news": {
        "Reuters": "https://www.reutersagency.com/feed/?best-topics=world-news&post_type=best",
        "BBC": "http://feeds.bbci.co.uk/news/world/rss.xml",
        "AP": "https://feedx.net/rss/apnews.xml",
        "Al Jazeera English": "https://www.aljazeera.com/xml/rss/all.xml",
        "Financial Times": "https://www.ft.com/world?format=rss",
        "The Economist": "https://www.economist.com/international/rss.xml",
        "The New York Times": "https://rss.nytimes.com/services/xml/rss/nyt/World.xml",
        "The Washington Post": "https://feeds.washingtonpost.com/rss/world",
    },
    "markets_world": {
        "Bloomberg": "https://feeds.bloomberg.com/markets/news.rss",
        "CNBC": "https://www.cnbc.com/id/10000664/device/rss/rss.html",
        "Yahoo Finance": "https://finance.yahoo.com/news/rssindex",
        "Financial Times": "https://www.ft.com/markets?format=rss",
        "Wall Street Journal": "https://feeds.a.dj.com/rss/RSSMarketsMain.xml",
        "MarketWatch": "https://feeds.content.dowjones.io/public/rss/mw_topstories",
        "Investing.com": "https://www.investing.com/rss/news.rss",
        "CoinDesk (Crypto)": "https://www.coindesk.com/arc/outboundfeeds/rss/",
    },
    "sports": {
        "ESPN": "https://www.espn.com/espn/rss/news",
        "BBC Sport": "http://feeds.bbci.co.uk/sport/rss.xml",
        "Sky Sports": "https://www.skysports.com/rss/12040",
        "Cricbuzz": "https://www.cricbuzz.com/rss/cb-plus-news",
        "ESPN Cricinfo": "https://www.espncricinfo.com/rss/content/story/news.xml",
        "Formula1.com": "https://www.formula1.com/content/fom-website/en/latest/all.xml",
        "NBA.com": "https://www.nba.com/rss/nba_news.rss",
        "FIFA": "https://www.fifa.com/rss/news.xml",
    },
    "movies_entertainment": {
        "Variety": "https://variety.com/feed/",
        "Deadline": "https://deadline.com/feed/",
        "Hollywood Reporter": "https://www.hollywoodreporter.com/feed/",
        "IGN": "https://feeds.ign.com/ign/all",
        "Rotten Tomatoes": "https://editorial.rottentomatoes.com/feed/",
        "IMDb News": "https://rss.imdb.com/news/",
        "Entertainment Weekly": "https://ew.com/feed/",
    },
}


import concurrent.futures

# --- 2. NITTER INTEGRATION ---
def check_nitter_instance(instance):
    url = f"https://{instance}/"
    headers = {"User-Agent": "MorningDigest/1.0"}
    try:
        req = urllib.request.Request(url, headers=headers, method="HEAD")
        with urllib.request.urlopen(req, timeout=3) as resp:
            if resp.status in (200, 301, 302):
                return instance
    except Exception:
        pass
    return None


def build_nitter_feeds():
    """Find a working Nitter instance concurrently and return feed URLs for tracked accounts."""
    working_instance = None
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(NITTER_INSTANCES)) as executor:
        futures = {executor.submit(check_nitter_instance, inst): inst for inst in NITTER_INSTANCES}
        for future in concurrent.futures.as_completed(futures):
            res = future.result()
            if res:
                working_instance = res
                break

    nitter_feeds = {}
    if working_instance:
        print(f"  [Nitter] Using working instance: {working_instance}")
        for acc in TWITTER_ACCOUNTS:
            nitter_feeds[f"X (@{acc})"] = f"https://{working_instance}/{acc}/rss"
    else:
        print("  [Nitter] Warning: No responsive Nitter instances found. Skipping X feeds.")

    return nitter_feeds


# --- 3. HELPER FUNCTIONS ---
def is_recent(entry, hours=HOURS_FRESH):
    """Check if an RSS entry was published within the last N hours."""
    st = entry.get("published_parsed") or entry.get("updated_parsed")
    if not st:
        return True  # Include if date cannot be parsed

    try:
        pub_ts = calendar.timegm(st)
        now_ts = time.time()
        return (now_ts - pub_ts) <= (hours * 3600)
    except Exception:
        return True


def normalize_title(title):
    """Normalize title for deduplication."""
    return re.sub(r"[^a-z0-9]", "", title.lower())


def extract_image_url(entry):
    """Extract news thumbnail/image URL from RSS entry."""
    # 1. Check media_content
    if "media_content" in entry and entry["media_content"]:
        for media in entry["media_content"]:
            if media.get("url"):
                return media["url"]

    # 2. Check media_thumbnail
    if "media_thumbnail" in entry and entry["media_thumbnail"]:
        for media in entry["media_thumbnail"]:
            if media.get("url"):
                return media["url"]

    # 3. Check enclosures
    if "enclosures" in entry and entry["enclosures"]:
        for enc in entry["enclosures"]:
            if enc.get("type", "").startswith("image/") and enc.get("href"):
                return enc["href"]

    # 4. Fallback: Parse img src from summary / content HTML
    raw_html = entry.get("summary", "") or entry.get("description", "")
    if "content" in entry and entry["content"]:
        raw_html += " " + " ".join([c.get("value", "") for c in entry["content"] if isinstance(c, dict)])

    if raw_html:
        soup = BeautifulSoup(raw_html, "html.parser")
        for img in soup.find_all("img"):
            src = img.get("src")
            if src and src.startswith("http") and not any(skip in src.lower() for skip in ["pixel", "tracker", "feedburner", "stat"]):
                return src

    return ""


def clean_summary(raw_summary, max_len=280):
    """Strip HTML tags and truncate summary text."""
    if not raw_summary:
        return ""

    soup = BeautifulSoup(raw_summary, "html.parser")
    text = soup.get_text(separator=" ").strip()
    text = re.sub(r"\s+", " ", text)
    text = html.unescape(text)

    if len(text) > max_len:
        text = text[: max_len - 3].rstrip() + "..."
    return text


def fetch_single_feed(source_name, feed_url):
    """Fetch single feed with custom headers."""
    headers = {"User-Agent": "MorningDigest/1.0"}
    try:
        req = urllib.request.Request(feed_url, headers=headers)
        with urllib.request.urlopen(req, timeout=4) as resp:
            data = resp.read()
        parsed = feedparser.parse(data)
        return source_name, feed_url, parsed.entries[:MAX_ARTICLES_PER_FEED]
    except Exception:
        return source_name, feed_url, []


# --- 4. ARTICLE FETCHING ---
def fetch_articles():
    """Fetch articles from all RSS feeds concurrently, filtering and deduplicating."""
    all_categories = RSS_FEEDS.copy()

    # Append Nitter feeds to trending
    nitter_feeds = build_nitter_feeds()
    if nitter_feeds:
        all_categories["trending"] = {**all_categories["trending"], **nitter_feeds}

    fetched_by_category = {}
    seen_titles = set()
    total_articles = 0

    for cat_name, feeds in all_categories.items():
        cat_articles = []
        fresh_count = 0
        too_old_count = 0
        dup_count = 0

        # Parallel fetch within each category
        with concurrent.futures.ThreadPoolExecutor(max_workers=min(15, len(feeds))) as executor:
            futures = [
                executor.submit(fetch_single_feed, s_name, f_url)
                for s_name, f_url in feeds.items()
            ]

            for future in concurrent.futures.as_completed(futures):
                source_name, feed_url, entries = future.result()

                for entry in entries:
                    title = entry.get("title", "").strip()
                    if not title:
                        continue

                    norm_title = normalize_title(title)
                    if norm_title in seen_titles:
                        dup_count += 1
                        continue

                    if not is_recent(entry):
                        too_old_count += 1
                        continue

                    seen_titles.add(norm_title)
                    fresh_count += 1

                    raw_summary = entry.get("summary", "") or entry.get("description", "")
                    max_len = 150 if "reddit.com" in feed_url.lower() else 280
                    summary = clean_summary(raw_summary, max_len=max_len)
                    link = entry.get("link", "")
                    img_url = extract_image_url(entry)

                    article_dict = {
                        "source": source_name,
                        "title": title,
                        "summary": summary,
                        "link": link,
                        "image_url": img_url,
                        "formatted": f"[{source_name}] {title}: {summary}",
                    }
                    cat_articles.append(article_dict)

        fetched_by_category[cat_name] = cat_articles
        total_articles += len(cat_articles)
        print(f"  Category '{cat_name}': {fresh_count} fresh | {too_old_count} too old | {dup_count} duplicates")

    return fetched_by_category, total_articles


# --- 5. GEMINI PROMPT ---
def build_prompt(articles_by_category):
    """Build the prompt for Gemini AI synthesis."""
    today_str = datetime.now().strftime("%B %d, %Y")

    content_blocks = []
    for cat_name, articles in articles_by_category.items():
        content_blocks.append(f"=== CATEGORY: {cat_name.upper()} ===")
        for art in articles:
            content_blocks.append(art["formatted"])
        content_blocks.append("\n")

    articles_text = "\n".join(content_blocks)

    prompt = f"""You are an elite newsletter curator writing in the distinct style of Superhuman AI and The Rundown AI.
Synthesize the provided raw news articles into a comprehensive morning briefing email.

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
## 🌅 Good Morning — {today_str} + one sentence naming the biggest story
## 🔥 Top 10 Trending News — EXACTLY 10 top trending news stories
## 🤖 Tech & AI — Up to 50 significant AI and technology stories
## Top 10 Pakistan News — EXACTLY 10 top news stories from Pakistan
## 🌍 Top 10 Global News — EXACTLY 10 top global news stories
## 📈 Markets & Economy — Up to 50 market moves, economy, and business stories
## ⚽ Sports Headlines — Up to 50 top sports scores, transfers, and headlines
## 🎬 Movies & Entertainment — Up to 50 newly released and upcoming movie news

RAW ARTICLES TO SYNTHESIZE:
{articles_text}
"""
    return prompt


# --- 6. GEMINI API CALL ---
def call_gemini(prompt):
    """Call Gemini API with automatic model fallback."""
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY environment variable is not set.")

    client = genai.Client(api_key=api_key)
    models_to_try = ["gemini-2.0-flash", "gemini-2.0-flash-lite", "gemini-2.5-flash", "gemini-2.5-pro"]

    last_error = None
    for model_name in models_to_try:
        try:
            print(f"  Attempting generation with model '{model_name}'...")
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
            )
            if response and response.text:
                return response.text
        except (errors.APIError, Exception) as e:
            err_msg = str(e)
            print(f"  Warning: Model '{model_name}' failed ({err_msg}). Falling back...")
            last_error = e

    raise RuntimeError(f"All Gemini models failed. Last error: {last_error}")


# --- 7. HTML EMAIL RENDERING ---
def parse_bullet(bullet_raw):
    """Parse a markdown bullet point into headline, body text, and source attribution."""
    text = bullet_raw.lstrip("-*•> ").strip()

    # Extract source (via Source Name)
    source_match = re.search(r"\(via\s+([^)]+)\)", text, re.IGNORECASE)
    source_name = source_match.group(1).strip() if source_match else ""
    if source_match:
        text = text[: source_match.start()].strip()

    # Extract bold headline **Headline**
    headline = ""
    headline_match = re.search(r"^\*\*(.*?)\*\*:?\s*", text)
    if headline_match:
        headline = headline_match.group(1).strip().rstrip("*: ")
        body = text[headline_match.end() :].strip()
    else:
        # Fallback split on first colon or period
        parts = re.split(r"[:\u2014—]\s*", text, maxsplit=1)
        if len(parts) == 2 and len(parts[0]) < 80:
            headline = parts[0].strip().rstrip("*: ")
            body = parts[1].strip()
        else:
            headline = ""
            body = text

    return headline, body, source_name


def find_image_for_source(source_name, articles_by_category):
    """Find an image thumbnail URL matching the source or story."""
    if not source_name:
        return ""

    source_clean = source_name.lower().replace("r/", "").replace("@", "")

    for articles in articles_by_category.values():
        for art in articles:
            art_src = art["source"].lower().replace("r/", "").replace("@", "")
            if source_clean in art_src or art_src in source_clean:
                if art.get("image_url"):
                    return art["image_url"]
    return ""


def build_html_email(markdown_text, articles_by_category):
    """Render a clean, responsive HTML email with side-by-side news images."""
    today_str = datetime.now().strftime("%B %d, %Y")

    lines = markdown_text.splitlines()

    good_morning_content = ""
    trending_bullets = []
    tech_ai_bullets = []
    pakistan_bullets = []
    global_bullets = []
    markets_bullets = []
    sports_bullets = []
    movies_bullets = []

    current_section = None

    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue

        if "Good Morning" in stripped and stripped.startswith("##"):
            current_section = "gm"
            gm_text = re.sub(r"^##\s*🌅?\s*Good Morning\s*[\u2014—\-]?\s*", "", stripped, flags=re.IGNORECASE)
            # Remove redundant date prefix if present in gm_text
            gm_text = re.sub(r"^[A-Z][a-z]+\s+\d{1,2},\s+\d{4}\s*[\u2014—+\-]?\s*", "", gm_text).strip()
            good_morning_content = gm_text
            continue
        elif "Trending" in stripped and stripped.startswith("##"):
            current_section = "trending"
            continue
        elif "Tech & AI" in stripped and stripped.startswith("##"):
            current_section = "tech"
            continue
        elif "Pakistan" in stripped and stripped.startswith("##"):
            current_section = "pakistan"
            continue
        elif "Global" in stripped and stripped.startswith("##"):
            current_section = "global"
            continue
        elif "Markets" in stripped and stripped.startswith("##"):
            current_section = "markets"
            continue
        elif "Sports" in stripped and stripped.startswith("##"):
            current_section = "sports"
            continue
        elif "Movies" in stripped and stripped.startswith("##"):
            current_section = "movies"
            continue
        elif stripped.startswith("##"):
            current_section = None
            continue

        if current_section == "gm":
            if not good_morning_content:
                good_morning_content = stripped
            else:
                good_morning_content += " " + stripped
        elif current_section == "trending":
            if stripped.startswith(("-", "*", "•")):
                trending_bullets.append(stripped)
        elif current_section == "tech" and stripped.startswith(("-", "*", "•")):
            tech_ai_bullets.append(stripped)
        elif current_section == "pakistan" and stripped.startswith(("-", "*", "•")):
            pakistan_bullets.append(stripped)
        elif current_section == "global" and stripped.startswith(("-", "*", "•")):
            global_bullets.append(stripped)
        elif current_section == "markets" and stripped.startswith(("-", "*", "•")):
            markets_bullets.append(stripped)
        elif current_section == "sports" and stripped.startswith(("-", "*", "•")):
            sports_bullets.append(stripped)
        elif current_section == "movies" and stripped.startswith(("-", "*", "•")):
            movies_bullets.append(stripped)

    def render_section_card(title, icon, header_color, border_color, bg_color, bullets):
        if not bullets:
            return ""

        bullet_rows = []
        for idx, b_raw in enumerate(bullets):
            headline, body, source = parse_bullet(b_raw)
            img_url = find_image_for_source(source, articles_by_category)

            source_html = f'<span style="font-family: Arial, sans-serif; font-size: 11px; font-style: italic; color: #A09890;">(via {html.escape(source)})</span>' if source else ""
            headline_html = f'<div style="font-family: Georgia, serif; font-size: 14px; font-weight: bold; color: #2D2D2D; margin-bottom: 3px;">{html.escape(headline)}</div>' if headline else ""
            body_html = f'<div style="font-family: Arial, sans-serif; font-size: 13px; line-height: 1.45; color: #555555;">{html.escape(body)} {source_html}</div>'

            img_cell = ""
            if img_url:
                img_cell = f'''
                <td width="80" align="right" valign="top" style="padding-left: 12px;">
                    <img src="{html.escape(img_url)}" alt="News Image" width="75" height="75" style="display: block; width: 75px; height: 75px; object-fit: cover; border-radius: 8px; border: 1px solid #E0E0E0;" />
                </td>
                '''

            border_bottom = 'border-bottom: 1px solid #E8E3DD;' if idx < len(bullets) - 1 else ''

            row_html = f'''
            <tr>
                <td style="padding: 10px 0; {border_bottom}">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                        <tr>
                            <td width="16" valign="top" style="font-family: Arial, sans-serif; font-size: 11px; color: #C4A882; padding-top: 3px;">▶</td>
                            <td valign="top" style="padding-left: 4px;">
                                {headline_html}
                                {body_html}
                            </td>
                            {img_cell}
                        </tr>
                    </table>
                </td>
            </tr>
            '''
            bullet_rows.append(row_html)

        card_html = f'''
        <div style="background-color: {bg_color}; border: 1px solid {border_color}; border-radius: 12px; margin-bottom: 20px; padding: 18px 20px; box-shadow: 0 2px 5px rgba(0,0,0,0.02);">
            <div style="font-family: Georgia, serif; font-size: 17px; font-weight: bold; color: {header_color}; padding-bottom: 8px; border-bottom: 2px solid {border_color}; margin-bottom: 12px;">
                {icon} {html.escape(title)}
            </div>
            <table width="100%" border="0" cellspacing="0" cellpadding="0">
                {''.join(bullet_rows)}
            </table>
        </div>
        '''
        return card_html

    # Section 1: Good morning card
    gm_card = ""
    if good_morning_content:
        gm_card = f'''
        <div style="background-color: #E8F5E9; border: 1px solid #7CB99A; border-radius: 12px; margin-bottom: 20px; padding: 18px 20px;">
            <div style="font-family: Georgia, serif; font-size: 17px; font-weight: bold; color: #2E7D52; margin-bottom: 8px;">
                🌅 Good Morning — {today_str}
            </div>
            <div style="font-family: Georgia, serif; font-size: 14px; font-style: italic; color: #2E7D52; line-height: 1.5;">
                {html.escape(good_morning_content)}
            </div>
        </div>
        '''

    # Section Cards
    trending_card = render_section_card("Top 10 Trending News", "🔥", "#C4622D", "#F4A261", "#FFFBF0", trending_bullets[:10])
    tech_card = render_section_card("Tech & AI", "🤖", "#C4622D", "#F4A261", "#FFF8F0", tech_ai_bullets)
    pakistan_card = render_section_card("Top 10 Pakistan News", "🇵🇰", "#1B4D3E", "#7CB99A", "#F0F7F4", pakistan_bullets[:10])
    global_card = render_section_card("Top 10 Global News", "🌍", "#2B5278", "#7BA4CB", "#F0F5FA", global_bullets[:10])
    markets_card = render_section_card("Markets & Economy", "📈", "#3A7D5A", "#A8D5B5", "#F0F7F4", markets_bullets)
    sports_card = render_section_card("Sports Headlines", "⚽", "#9C4100", "#E09A67", "#FFF8F2", sports_bullets)
    movies_card = render_section_card("Movies & Entertainment", "🎬", "#6A2D8A", "#B8860B", "#FAF4FC", movies_bullets)

    full_email = f'''<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Morning Digest — {today_str}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F7F4EF; font-family: Arial, sans-serif; -webkit-font-smoothing: antialiased;">
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #F7F4EF; padding: 25px 0;">
        <tr>
            <td align="center">
                <table width="650" border="0" cellspacing="0" cellpadding="0" style="max-width: 650px; width: 100%; background-color: #FFFFFF; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
                    <!-- Header -->
                    <tr>
                        <td style="background-color: #E8F5E9; padding: 24px 20px; text-align: center; border-bottom: 1px solid #7CB99A;">
                            <div style="font-family: Arial, sans-serif; font-size: 11px; font-weight: bold; letter-spacing: 2px; color: #2E7D52; text-transform: uppercase; margin-bottom: 4px;">
                                MORNING DIGEST
                            </div>
                            <h1 style="font-family: Georgia, serif; font-size: 24px; margin: 4px 0 6px 0; color: #1B4D3E; font-weight: bold;">
                                Your Daily Brief
                            </h1>
                            <div style="font-family: Arial, sans-serif; font-size: 13px; color: #555555;">
                                {today_str}
                            </div>
                        </td>
                    </tr>

                    <!-- Body Content -->
                    <tr>
                        <td style="padding: 20px;">
                            {gm_card}
                            {trending_card}
                            {tech_card}
                            {pakistan_card}
                            {global_card}
                            {markets_card}
                            {sports_card}
                            {movies_card}
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="background-color: #EDE9E3; padding: 16px 20px; text-align: center; font-family: Arial, sans-serif; font-size: 11px; color: #777777; border-top: 1px solid #E0DACF;">
                            Morning Digest . Only news from the last 24 hours
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
'''
    return full_email


# --- 8. EMAIL SENDING ---
def send_email(html_content):
    """Send the HTML email using Gmail SMTP_SSL."""
    gmail_user = os.environ.get("GMAIL_ADDRESS")
    gmail_password = os.environ.get("GMAIL_APP_PASSWORD")
    recipient = os.environ.get("RECIPIENT_EMAIL")

    if not (gmail_user and gmail_password and recipient):
        raise ValueError("Missing email configuration: GMAIL_ADDRESS, GMAIL_APP_PASSWORD, or RECIPIENT_EMAIL.")

    today_str = datetime.now().strftime("%B %d, %Y")
    subject = f"Morning Digest — {today_str}"

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"Morning Digest <{gmail_user}>"
    msg["To"] = recipient

    # Fallback text
    text_part = MIMEText("Please enable HTML to view your Morning Digest.", "plain")
    html_part = MIMEText(html_content, "html")

    msg.attach(text_part)
    msg.attach(html_part)

    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
        server.login(gmail_user, gmail_password)
        server.sendmail(gmail_user, recipient, msg.as_string())

    print(f"Done! Digest sent to {recipient}")


# --- 9. MAIN FUNCTION ---
def main():
    print("[1/4] Fetching articles...")
    articles_by_cat, total_articles = fetch_articles()

    if total_articles == 0:
        print("No fresh articles found in the last 24 hours. Exiting early.")
        sys.exit(0)

    print(f"Total fresh articles collected: {total_articles}")

    print("[2/4] Calling Gemini...")
    prompt = build_prompt(articles_by_cat)
    markdown_output = call_gemini(prompt)

    print("[3/4] Building HTML email...")
    html_email = build_html_email(markdown_output, articles_by_cat)

    print("[4/4] Sending email...")
    send_email(html_email)


if __name__ == "__main__":
    main()
