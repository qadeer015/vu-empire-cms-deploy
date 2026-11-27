"use strict";

const STATIC_CACHE = "vu-empire-cms-static-v2";
const API_CACHE = "vu-empire-cms-api-v2";
const LEGACY_CACHE = "vu-empire-cms-cache-v0.1.01";
const CACHE_TIMESTAMP_HEADER = "x-sw-cached-at";
const API_CACHE_MAX_AGE_MS = 5 * 60 * 1000;
const MAX_API_CACHE_ENTRIES = 50;
const OFFLINE_PAGE = "/offline.html";
const STATIC_ASSETS = [
    OFFLINE_PAGE,
    "/assets/dist/css/bundle.css",
    "/assets/dist/js/bundle.js",
    "/assets/brand/logo.png",
    "/assets/brand/genie.png",
    "/lib/bootstrap.min.js",
    "/javascript/session-keep-alive.js",
];
const STATIC_PATH_PREFIXES = [
    "/assets/",
    "/stylesheet/",
    "/javascript/",
    "/lib/",
    "/img/",
];
const PUBLIC_API_PATHS = new Set([
    "/api/releases",
    "/api/releases/latest",
]);

const inFlightApiRequests = new Map();
const REFRESH_INTERVAL_MS = 15 * 60 * 1000;
const REFRESH_ENDPOINT = "/api/auth/refresh-token";
const REFRESH_MESSAGE = "REFRESH_SESSION";

let refreshTimerId = null;

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then((cache) => cache.addAll(STATIC_ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((cacheName) => {
            const isOutdatedCache =
                cacheName === LEGACY_CACHE ||
                (cacheName.startsWith("vu-empire-cms-static-") && cacheName !== STATIC_CACHE) ||
                (cacheName.startsWith("vu-empire-cms-api-") && cacheName !== API_CACHE);

            return isOutdatedCache ? caches.delete(cacheName) : undefined;
        }));
        await self.clients.claim();
        startRefreshTimer();
    })());
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    const url = new URL(request.url);

    if (request.method !== "GET" || url.origin !== self.location.origin) {
        return;
    }

    if (request.mode === "navigate") {
        event.respondWith(
            fetch(request).catch(async () =>
                (await caches.match(OFFLINE_PAGE)) || Response.error()
            )
        );
        return;
    }

    if (isPublicApiRequest(request, url)) {
        event.respondWith(handlePublicApiRequest(request));
        return;
    }

    if (STATIC_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
        event.respondWith(handleStaticRequest(request));
    }
});

self.addEventListener("periodicsync", (event) => {
    if (event.tag === "session-refresh") {
        event.waitUntil(refreshAllClients());
    }
});

self.addEventListener("message", (event) => {
    if (event.data && event.data.type === "REFRESH_NOW") {
        event.waitUntil(refreshAllClients());
    }
});

if (self.registration.active) {
    startRefreshTimer();
}

async function handleStaticRequest(request) {
    const cache = await caches.open(STATIC_CACHE);
    const cachedResponse = await cache.match(request);
    if (cachedResponse) return cachedResponse;

    const response = await fetch(request);
    if (response.ok && response.type === "basic") {
        try {
            await cache.put(request, response.clone());
        } catch (error) {
            console.warn("[SW] Unable to cache static asset:", error.message);
        }
    }
    return response;
}

async function handlePublicApiRequest(request) {
    const cache = await caches.open(API_CACHE);
    const cachedEntry = await getCachedApiEntry(cache, request);
    if (cachedEntry && cachedEntry.isFresh) {
        return cachedEntry.response;
    }

    try {
        return await fetchAndCacheApiResponse(cache, request);
    } catch (error) {
        if (cachedEntry) return cachedEntry.response;
        throw error;
    }
}

async function getCachedApiEntry(cache, request) {
    const cachedResponse = await cache.match(request);
    if (!cachedResponse) return null;

    const cachedAt = Number(cachedResponse.headers.get(CACHE_TIMESTAMP_HEADER));
    const age = Date.now() - cachedAt;
    return {
        response: responseWithoutCacheTimestamp(cachedResponse),
        isFresh: Number.isFinite(cachedAt) && age >= 0 && age < API_CACHE_MAX_AGE_MS,
    };
}

function fetchAndCacheApiResponse(cache, request) {
    const requestKey = request.url;
    const existingRequest = inFlightApiRequests.get(requestKey);
    if (existingRequest) {
        return existingRequest.then((response) => response.clone());
    }

    const networkRequest = new Request(request, { credentials: "omit" });
    const networkPromise = fetch(networkRequest)
        .then(async (response) => {
            if (
                response.ok &&
                response.type === "basic" &&
                (response.headers.get("content-type") || "").includes("application/json")
            ) {
                const headers = new Headers(response.headers);
                headers.set(CACHE_TIMESTAMP_HEADER, String(Date.now()));
                const cachedResponse = new Response(response.clone().body, {
                    status: response.status,
                    statusText: response.statusText,
                    headers,
                });

                try {
                    await cache.put(request, cachedResponse);
                    await trimApiCache(cache);
                } catch (error) {
                    console.warn("[SW] Unable to cache public API response:", error.message);
                }
            }
            return response;
        })
        .finally(() => inFlightApiRequests.delete(requestKey));

    inFlightApiRequests.set(requestKey, networkPromise);
    return networkPromise.then((response) => response.clone());
}

function responseWithoutCacheTimestamp(response) {
    const headers = new Headers(response.headers);
    headers.delete(CACHE_TIMESTAMP_HEADER);
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
}

async function trimApiCache(cache) {
    const requests = await cache.keys();
    const expiredRequests = requests.slice(0, Math.max(0, requests.length - MAX_API_CACHE_ENTRIES));
    await Promise.all(expiredRequests.map((request) => cache.delete(request)));
}

function isPublicApiRequest(request, url) {
    return request.method === "GET" &&
        !request.headers.has("authorization") &&
        PUBLIC_API_PATHS.has(url.pathname);
}

function startRefreshTimer() {
    stopRefreshTimer();
    refreshTimerId = setInterval(() => refreshAllClients(), REFRESH_INTERVAL_MS);
    if ("periodicSync" in self.registration) {
        self.registration.periodicSync
            .register("session-refresh", { minInterval: REFRESH_INTERVAL_MS })
            .catch(() => {});
    }
    console.log("[SW] Session refresh timer started (every 15 min)");
}

function stopRefreshTimer() {
    if (refreshTimerId) {
        clearInterval(refreshTimerId);
        refreshTimerId = null;
    }
}

async function refreshFromWorker() {
    try {
        const response = await fetch(REFRESH_ENDPOINT, {
            method: "PATCH",
            credentials: "include",
            headers: { Accept: "application/json" },
        });
        if (response.status === 401) {
            stopRefreshTimer();
            console.log("[SW] Refresh returned 401 — user not logged in, timer stopped.");
            return false;
        }
        console.log("[SW] Refresh from worker status:", response.status);
        return response.ok;
    } catch (error) {
        console.warn("[SW] Refresh fetch failed (offline?):", error.message);
        return false;
    }
}

async function refreshAllClients() {
    const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
    });

    if (clients.length === 0) {
        console.log("[SW] No open clients; skipping refresh.");
        return;
    }

    clients.forEach((client) => client.postMessage({ type: REFRESH_MESSAGE }));
    console.log(`[SW] Sent ${REFRESH_MESSAGE} to ${clients.length} client(s).`);
    await refreshFromWorker();
}
