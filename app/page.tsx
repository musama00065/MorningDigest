"use client";

import { useState, useEffect, useRef } from "react";
import {
  RefreshCw,
  Sun,
  Moon,
  Copy,
  Check,
  Sparkles,
  Newspaper,
  TrendingUp,
  Globe,
  Bot,
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface BulletItem {
  headline: string;
  body: string;
  source: string;
  link?: string;
  imageUrl: string;
}

interface DigestSection {
  id: string;
  title: string;
  icon: string;
  bullets: BulletItem[];
}

interface DigestData {
  date: string;
  goodMorning: string;
  sections: DigestSection[];
  stats: {
    totalArticles: number;
    categories: Record<string, number>;
  };
  markdown: string;
  cached: boolean;
  cacheAgeMinutes?: number;
  cachedAt?: string;
}

export default function Home() {
  const [digest, setDigest] = useState<DigestData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});

  const tabsRef = useRef<HTMLDivElement>(null);

  const scrollTabs = (direction: "left" | "right") => {
    if (tabsRef.current) {
      const distance = direction === "left" ? -220 : 220;
      tabsRef.current.scrollBy({ left: distance, behavior: "smooth" });
    }
  };

  const toggleExpand = (key: string) => {
    setExpandedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [copied, setCopied] = useState<boolean>(false);

  const fetchDigest = async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/digest${forceRefresh ? "?refresh=true" : ""}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load morning digest.");
      }
      setDigest(data);
    } catch (err: any) {
      setError(err.message || "An error occurred while fetching the digest.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDigest();
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);
  };

  const copyToClipboard = () => {
    if (!digest) return;
    const text = `${digest.date} — Morning Digest\n\nGood Morning:\n${digest.goodMorning}\n\n` +
      digest.sections
        .map(
          (s) =>
            `## ${s.icon} ${s.title}\n` +
            s.bullets
              .map(
                (b) =>
                  `• ${b.headline ? `**${b.headline}**: ` : ""}${b.body} (via ${b.source})`
              )
              .join("\n")
        )
        .join("\n\n");

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const filteredSections = digest
    ? activeTab === "all"
      ? digest.sections
      : digest.sections.filter((s) => s.id === activeTab)
    : [];

  return (
    <div style={{ maxWidth: "800px", margin: "0 auto", padding: "24px 16px 60px 16px" }}>
      {/* Top Header Controls Bar */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "24px",
          paddingBottom: "16px",
          borderBottom: "1px solid var(--border-color)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span className="badge" style={{ backgroundColor: "var(--gm-bg)", color: "var(--gm-text)" }}>
            <Sparkles size={14} /> LIVE BRIEFING
          </span>
          {digest?.cached && digest.cacheAgeMinutes !== undefined && (
            <span style={{ fontSize: "12px", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
              <Clock size={12} /> Cached {digest.cacheAgeMinutes}m ago
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            onClick={copyToClipboard}
            disabled={!digest || loading}
            title="Copy briefing to clipboard"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid var(--border-color)",
              backgroundColor: "var(--bg-card)",
              color: "var(--text-primary)",
              cursor: digest ? "pointer" : "not-allowed",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            {copied ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
            {copied ? "Copied!" : "Copy"}
          </button>

          <button
            onClick={() => fetchDigest(true)}
            disabled={refreshing || loading}
            title="Refresh briefing"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid var(--border-color)",
              backgroundColor: "var(--bg-card)",
              color: "var(--text-primary)",
              cursor: refreshing ? "wait" : "pointer",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            <RefreshCw size={14} className={refreshing ? "spin-animation" : ""} style={{ animation: refreshing ? "spin 1s linear infinite" : "none" }} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>

          <button
            onClick={toggleTheme}
            title="Toggle theme"
            style={{
              padding: "8px",
              borderRadius: "8px",
              border: "1px solid var(--border-color)",
              backgroundColor: "var(--bg-card)",
              color: "var(--text-primary)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
            }}
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </div>
      </header>

      {/* Main Title Banner */}
      <div style={{ textAlign: "center", marginBottom: "32px" }}>
        <div
          style={{
            fontFamily: "Inter, sans-serif",
            fontSize: "11px",
            fontWeight: 700,
            letterSpacing: "2px",
            color: "var(--gm-text)",
            textTransform: "uppercase",
            marginBottom: "6px",
          }}
        >
          MORNING DIGEST
        </div>
        <h1
          style={{
            fontSize: "32px",
            fontWeight: 800,
            color: "var(--text-primary)",
            marginBottom: "8px",
            letterSpacing: "-0.5px",
          }}
        >
          Your Daily Executive Brief
        </h1>
        <p style={{ fontSize: "14px", color: "var(--text-secondary)", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
          <Calendar size={14} /> {digest ? digest.date : new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
        </p>
      </div>

      {/* Category Navigation Tabs with Side Arrows */}
      <div style={{ position: "relative", display: "flex", alignItems: "center", marginBottom: "24px" }}>
        <button
          onClick={() => scrollTabs("left")}
          aria-label="Scroll left"
          style={{
            position: "absolute",
            left: "-12px",
            zIndex: 10,
            width: "32px",
            height: "32px",
            borderRadius: "50%",
            border: "1px solid var(--border-color)",
            backgroundColor: "var(--bg-card)",
            color: "var(--text-primary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
          }}
        >
          <ChevronLeft size={18} />
        </button>

        <div className="nav-tabs-container" ref={tabsRef} style={{ width: "100%", paddingLeft: "24px", paddingRight: "24px", marginBottom: 0 }}>
          <button
            onClick={() => setActiveTab("all")}
            className="tab-btn"
            style={{
              backgroundColor: activeTab === "all" ? "var(--text-primary)" : "var(--bg-card)",
              color: activeTab === "all" ? "var(--bg-main)" : "var(--text-secondary)",
              boxShadow: activeTab === "all" ? "0 2px 8px rgba(0,0,0,0.12)" : "none",
            }}
          >
            All Sections
          </button>

          <button
            onClick={() => setActiveTab("trending")}
            className="tab-btn"
            style={{
              backgroundColor: activeTab === "trending" ? "var(--trending-header)" : "var(--bg-card)",
              color: activeTab === "trending" ? "#FFFFFF" : "var(--text-secondary)",
            }}
          >
            🔥 Top 10 Trending
          </button>

          <button
            onClick={() => setActiveTab("tech")}
            className="tab-btn"
            style={{
              backgroundColor: activeTab === "tech" ? "var(--tech-header)" : "var(--bg-card)",
              color: activeTab === "tech" ? "#FFFFFF" : "var(--text-secondary)",
            }}
          >
            <Bot size={14} /> Tech & AI
          </button>

          <button
            onClick={() => setActiveTab("pakistan")}
            className="tab-btn"
            style={{
              backgroundColor: activeTab === "pakistan" ? "var(--pakistan-header)" : "var(--bg-card)",
              color: activeTab === "pakistan" ? "#FFFFFF" : "var(--text-secondary)",
            }}
          >
            Pakistan News
          </button>

          <button
            onClick={() => setActiveTab("global")}
            className="tab-btn"
            style={{
              backgroundColor: activeTab === "global" ? "var(--global-header)" : "var(--bg-card)",
              color: activeTab === "global" ? "#FFFFFF" : "var(--text-secondary)",
            }}
          >
            <Globe size={14} /> Global News
          </button>

          <button
            onClick={() => setActiveTab("markets")}
            className="tab-btn"
            style={{
              backgroundColor: activeTab === "markets" ? "var(--markets-header)" : "var(--bg-card)",
              color: activeTab === "markets" ? "#FFFFFF" : "var(--text-secondary)",
            }}
          >
            <TrendingUp size={14} /> Markets
          </button>

          <button
            onClick={() => setActiveTab("sports")}
            className="tab-btn"
            style={{
              backgroundColor: activeTab === "sports" ? "var(--sports-header)" : "var(--bg-card)",
              color: activeTab === "sports" ? "#FFFFFF" : "var(--text-secondary)",
            }}
          >
            ⚽ Sports
          </button>

          <button
            onClick={() => setActiveTab("movies")}
            className="tab-btn"
            style={{
              backgroundColor: activeTab === "movies" ? "var(--movies-header)" : "var(--bg-card)",
              color: activeTab === "movies" ? "#FFFFFF" : "var(--text-secondary)",
            }}
          >
            🎬 Movies
          </button>
        </div>

        <button
          onClick={() => scrollTabs("right")}
          aria-label="Scroll right"
          style={{
            position: "absolute",
            right: "-12px",
            zIndex: 10,
            width: "32px",
            height: "32px",
            borderRadius: "50%",
            border: "1px solid var(--border-color)",
            backgroundColor: "var(--bg-card)",
            color: "var(--text-primary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
          }}
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="skeleton" style={{ height: "100px", borderRadius: "12px" }}></div>
          <div className="skeleton" style={{ height: "200px", borderRadius: "12px" }}></div>
          <div className="skeleton" style={{ height: "200px", borderRadius: "12px" }}></div>
        </div>
      )}

      {/* Error Message */}
      {error && !loading && (
        <div
          style={{
            padding: "20px",
            borderRadius: "12px",
            backgroundColor: "#FEE2E2",
            border: "1px solid #FCA5A5",
            color: "#991B1B",
            textAlign: "center",
          }}
        >
          <p style={{ fontWeight: 600, marginBottom: "8px" }}>Failed to generate digest</p>
          <p style={{ fontSize: "13px", marginBottom: "12px" }}>{error}</p>
          <button
            onClick={() => fetchDigest(true)}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              backgroundColor: "#991B1B",
              color: "#FFFFFF",
              border: "none",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: "13px",
            }}
          >
            Retry Now
          </button>
        </div>
      )}

      {/* Digest Content */}
      {!loading && !error && digest && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Good Morning Hero */}
          {digest.goodMorning && (activeTab === "all" || activeTab === "gm") && (
            <div
              style={{
                backgroundColor: "var(--gm-bg)",
                border: "1px solid var(--gm-border)",
                borderRadius: "12px",
                padding: "20px 24px",
                boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
              }}
            >
              <h2
                style={{
                  fontSize: "18px",
                  fontWeight: 700,
                  color: "var(--gm-text)",
                  marginBottom: "8px",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                🌅 Good Morning
              </h2>
              <p
                className="serif-headline"
                style={{
                  fontSize: "15px",
                  fontStyle: "italic",
                  color: "var(--gm-text)",
                  lineHeight: "1.6",
                }}
              >
                {digest.goodMorning}
              </p>
            </div>
          )}

          {/* Section Cards */}
          {filteredSections.map((sec) => {
            const cardBg =
              sec.id === "tech"
                ? "var(--tech-bg)"
                : sec.id === "pakistan"
                ? "var(--pakistan-bg)"
                : sec.id === "global"
                ? "var(--global-bg)"
                : sec.id === "markets"
                ? "var(--markets-bg)"
                : sec.id === "sports"
                ? "var(--sports-bg)"
                : sec.id === "movies"
                ? "var(--movies-bg)"
                : "var(--trending-bg)";

            const cardBorder =
              sec.id === "tech"
                ? "var(--tech-border)"
                : sec.id === "pakistan"
                ? "var(--pakistan-border)"
                : sec.id === "global"
                ? "var(--global-border)"
                : sec.id === "markets"
                ? "var(--markets-border)"
                : sec.id === "sports"
                ? "var(--sports-border)"
                : sec.id === "movies"
                ? "var(--movies-border)"
                : "var(--trending-border)";

            const headerColor =
              sec.id === "tech"
                ? "var(--tech-header)"
                : sec.id === "pakistan"
                ? "var(--pakistan-header)"
                : sec.id === "global"
                ? "var(--global-header)"
                : sec.id === "markets"
                ? "var(--markets-header)"
                : sec.id === "sports"
                ? "var(--sports-header)"
                : sec.id === "movies"
                ? "var(--movies-header)"
                : "var(--trending-header)";

            return (
              <div
                key={sec.id}
                className="custom-card"
                style={{
                  backgroundColor: cardBg,
                  border: `1px solid ${cardBorder}`,
                  borderRadius: "12px",
                  padding: "20px 24px",
                }}
              >
                <div
                  style={{
                    fontSize: "18px",
                    fontWeight: 700,
                    color: headerColor,
                    paddingBottom: "10px",
                    borderBottom: `2px solid ${cardBorder}`,
                    marginBottom: "16px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <span>{sec.icon}</span> {sec.title}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {sec.bullets.map((b, idx) => {
                    const itemKey = `${sec.id}-${idx}`;
                    const isExpanded = !!expandedItems[itemKey];

                    return (
                      <div
                        key={idx}
                        onClick={() => toggleExpand(itemKey)}
                        className="expandable-news-card"
                        style={{
                          padding: isExpanded ? "16px" : "12px",
                          borderRadius: "10px",
                          border: isExpanded
                            ? `1px solid ${cardBorder}`
                            : "1px solid var(--border-color)",
                          backgroundColor: isExpanded
                            ? "var(--bg-card)"
                            : "transparent",
                          cursor: "pointer",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "10px",
                          }}
                        >
                          <span
                            style={{
                              color: headerColor,
                              fontSize: "12px",
                              marginTop: "2px",
                              transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
                              transition: "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
                              display: "inline-block",
                            }}
                          >
                            ▶
                          </span>

                          <div style={{ flex: 1 }}>
                            {b.headline && (
                              <h3
                                className="serif-headline"
                                style={{
                                  fontSize: "15px",
                                  fontWeight: 700,
                                  color: "var(--text-primary)",
                                  marginBottom: "4px",
                                  lineHeight: 1.35,
                                }}
                              >
                                {b.headline}
                              </h3>
                            )}

                            {!isExpanded && (
                              <p
                                style={{
                                  fontSize: "13px",
                                  color: "var(--text-secondary)",
                                  lineHeight: 1.45,
                                  display: "-webkit-box",
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: "vertical",
                                  overflow: "hidden",
                                }}
                              >
                                {b.body}{" "}
                                {b.source && (
                                  <span
                                    style={{
                                      fontSize: "11px",
                                      fontStyle: "italic",
                                      color: "var(--text-muted)",
                                      marginLeft: "4px",
                                    }}
                                  >
                                    (via{" "}
                                    {b.link ? (
                                      <a
                                        href={b.link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        style={{ color: "inherit", textDecoration: "underline" }}
                                      >
                                        {b.source}
                                      </a>
                                    ) : (
                                      b.source
                                    )}
                                    )
                                  </span>
                                )}
                              </p>
                            )}
                          </div>

                          {!isExpanded && b.imageUrl && (
                            <img
                              src={b.imageUrl}
                              alt="Thumbnail"
                              loading="lazy"
                              decoding="async"
                              className="news-thumbnail"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = "none";
                              }}
                            />
                          )}
                        </div>

                        {/* Expanded Card Format Details */}
                        {isExpanded && (
                          <div
                            style={{
                              marginTop: "6px",
                              paddingTop: "12px",
                              borderTop: "1px solid var(--border-color)",
                              display: "flex",
                              flexDirection: "column",
                              gap: "12px",
                            }}
                          >
                            <p
                              style={{
                                fontSize: "14px",
                                color: "var(--text-primary)",
                                lineHeight: 1.6,
                              }}
                            >
                              {b.body}
                            </p>

                            {b.imageUrl && (
                              <img
                                src={b.imageUrl}
                                alt="Source Image"
                                loading="lazy"
                                decoding="async"
                                className="news-full-img"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = "none";
                                }}
                              />
                            )}

                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                flexWrap: "wrap",
                                gap: "8px",
                                marginTop: "4px",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "12px",
                                  fontWeight: 600,
                                  color: headerColor,
                                  backgroundColor: cardBg,
                                  padding: "4px 10px",
                                  borderRadius: "12px",
                                  border: `1px solid ${cardBorder}`,
                                }}
                              >
                                Source: {b.source}
                              </span>

                              {b.link && (
                                <a
                                  href={b.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    color: "#FFFFFF",
                                    backgroundColor: headerColor,
                                    padding: "6px 14px",
                                    borderRadius: "16px",
                                    textDecoration: "none",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                  }}
                                >
                                  Read full story on {b.source} ↗
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer */}
      <footer
        style={{
          marginTop: "40px",
          paddingTop: "20px",
          borderTop: "1px solid var(--border-color)",
          textAlign: "center",
          fontSize: "12px",
          color: "var(--text-muted)",
        }}
      >
        Morning Digest . Only news from the last 24 hours
      </footer>

      <style jsx global>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
