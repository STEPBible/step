package com.tyndalehouse.step.guice;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.inject.Singleton;
import javax.servlet.Filter;
import javax.servlet.FilterChain;
import javax.servlet.FilterConfig;
import javax.servlet.ServletContext;
import javax.servlet.ServletException;
import javax.servlet.ServletRequest;
import javax.servlet.ServletResponse;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Serves the content of the User Guide (J_Apps/J_UserGuide), and lets people who know the password edit it live.
 * <p>
 * Edited files are kept outside the web app, so that a new build does not lose them, in
 * <code>{step.userguide.dir}/{web app folder name}/</code>, and are served instead of the files shipped in the WAR.
 * Every version that is replaced is kept under <code>history/</code>. Publishing makes a copy under
 * <code>published/</code>, which the public servers fetch (scripts/pull-user-guide.sh).
 * <p>
 * Editing is off unless that folder has a <code>password.txt</code> (at least 16 characters).
 * <p>
 * The address is under /J_Apps because on our servers Apache, not Tomcat, answers for /html and /images.
 */
@Singleton
public class UserGuideEditFilter implements Filter {
    public static final String LIVE_URL = "/J_Apps/J_UserGuide/live/";

    private static final Logger LOGGER = LoggerFactory.getLogger(UserGuideEditFilter.class);
    private static final String NAV = "j_userGuide_nav.json";
    private static final String ID = "[a-z0-9_-]{1,80}";
    // Nothing else can be read or written, so password.txt and history/ are never reachable.
    private static final Pattern CONTENT = Pattern.compile(LIVE_URL + "(" + Pattern.quote(NAV) + "|pages/"
            + ID + "\\.html|images/[0-9a-f]{16}\\.(?:png|jpg|gif|webp))");
    private static final String WAR_GUIDE = "/html/json/J_AppsJson/J_UserGuide/";
    private static final String WAR_IMAGES = "/images/J_AppsImages/J_UserGuide/";
    private static final int MAX_BYTES = 10 * 1024 * 1024;
    private static final int MIN_PASSWORD = 16;
    private static final int MAX_FAILURES_PER_MINUTE = 10;
    private static final long SESSION_MS = 8 * 60 * 60 * 1000L;

    private final ObjectMapper mapper = new ObjectMapper();
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Long> sessions = new ConcurrentHashMap<String, Long>(); // sessionKey -> expiry
    private final String base;
    private ServletContext context;
    private Path dir; // null when not configured
    private long failureWindow;
    private int failures;

    public UserGuideEditFilter() {
        this(System.getProperty("step.userguide.dir"));
    }

    UserGuideEditFilter(final String base) {
        this.base = base;
    }

    @Override
    public void init(final FilterConfig config) {
        this.context = config.getServletContext();
        final String webApp = this.context.getRealPath("/");
        // One folder per web app: dev, staging and test run in the same Tomcat.
        this.dir = this.base == null || webApp == null ? null : Paths.get(this.base).resolve(Paths.get(webApp).getFileName());
    }

    @Override
    public void doFilter(final ServletRequest req, final ServletResponse res, final FilterChain chain)
            throws IOException, ServletException {
        final HttpServletRequest request = (HttpServletRequest) req;
        final HttpServletResponse response = (HttpServletResponse) res;
        final String path = request.getRequestURI().substring(request.getContextPath().length());
        final String method = request.getMethod();

        if (path.equals(LIVE_URL + "session")) {
            session(request, response, method);
            return;
        }

        final Matcher m = CONTENT.matcher(path);
        final boolean publish = path.equals(LIVE_URL + "publish") && "POST".equals(method);
        if (!publish && !m.matches()) {
            chain.doFilter(req, res);
            return;
        }

        if (publish || "PUT".equals(method) || "DELETE".equals(method)) {
            if (!isLoggedIn(request, password())) {
                response.sendError(HttpServletResponse.SC_UNAUTHORIZED);
            } else if (publish) {
                publish(response);
            } else if ("PUT".equals(method)) {
                put(request, response, m.group(1));
            } else {
                delete(response, m.group(1));
            }
            return;
        }
        get(request, response, m.group(1));
    }

    private void get(final HttpServletRequest request, final HttpServletResponse response, final String file)
            throws IOException {
        final byte[] content = current(file);
        if (content == null) {
            response.sendError(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        final String hash = hex(sha256(content));
        response.setHeader("ETag", "W/\"" + hash + "\"");
        final String known = request.getHeader("If-None-Match");
        if (known != null && known.contains(hash)) {
            response.setStatus(HttpServletResponse.SC_NOT_MODIFIED);
            return;
        }
        response.setContentType(contentType(file));
        response.setHeader("Cache-Control", "no-cache");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Content-Security-Policy", "sandbox"); // no scripts if someone opens a page file directly
        response.setContentLength(content.length);
        if (!"HEAD".equals(request.getMethod())) {
            response.getOutputStream().write(content);
        }
    }

    /** GET: is editing available, and is this token still valid? POST: log in (the body is the password). */
    private void session(final HttpServletRequest request, final HttpServletResponse response, final String method)
            throws IOException {
        final String password = password();
        String token = null;
        if ("POST".equals(method)) {
            if (password == null) {
                response.sendError(HttpServletResponse.SC_NOT_FOUND);
                return;
            }
            if (tooManyFailures()) {
                response.sendError(429);
                return;
            }
            final byte[] given = read(request.getInputStream(), 1024);
            if (given == null || !MessageDigest.isEqual(sha256(given), sha256(utf8(password)))) {
                countFailure();
                LOGGER.warn("User Guide editor: wrong password");
                response.sendError(HttpServletResponse.SC_FORBIDDEN);
                return;
            }
            token = newToken(password);
        }
        response.setContentType("application/json;charset=UTF-8");
        response.setHeader("Cache-Control", "no-store");
        final boolean loggedIn = token != null || isLoggedIn(request, password);
        response.getWriter().write("{\"enabled\":" + (password != null) + ",\"loggedIn\":" + loggedIn
                + (token == null ? "" : ",\"token\":\"" + token + "\"") + "}");
    }

    private synchronized void put(final HttpServletRequest request, final HttpServletResponse response,
                                  final String file) throws IOException {
        final byte[] content = read(request.getInputStream(), MAX_BYTES);
        if (content == null) {
            response.sendError(HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE);
            return;
        }
        if (file.equals(NAV) && !isValidNav(content)) {
            response.sendError(HttpServletResponse.SC_BAD_REQUEST);
            return;
        }
        // X-Base-Hash is the version the editor started from: refuse to overwrite somebody else's changes.
        // Pictures are named after their content, and a page which is not in the menu is new.
        if (file.equals(NAV) || file.startsWith("pages/") && isInNav(file)) {
            final byte[] current = current(file);
            if (current != null && !hex(sha256(current)).equals(request.getHeader("X-Base-Hash"))) {
                response.sendError(HttpServletResponse.SC_CONFLICT);
                return;
            }
        }

        keepOldVersion(this.dir.resolve(file));
        write(this.dir.resolve(file), content);
        LOGGER.info("User Guide editor: saved {}", file);
        response.setStatus(HttpServletResponse.SC_NO_CONTENT);
    }

    /** The menu no longer lists the page by now; a copy shipped in the WAR may remain, but nothing leads to it. */
    private synchronized void delete(final HttpServletResponse response, final String file) throws IOException {
        if (!file.startsWith("pages/")) {
            response.sendError(HttpServletResponse.SC_METHOD_NOT_ALLOWED);
            return;
        }
        keepOldVersion(this.dir.resolve(file));
        Files.deleteIfExists(this.dir.resolve(file));
        LOGGER.info("User Guide editor: deleted {}", file);
        response.setStatus(HttpServletResponse.SC_NO_CONTENT);
    }

    /** The public servers fetch published/. The menu goes last: it must not list a page before it is there. */
    private synchronized void publish(final HttpServletResponse response) throws IOException {
        final Path published = this.dir.resolve("published");
        final byte[] nav = current(NAV);
        final Iterator<String> ids = this.mapper.readTree(nav).get("pages").fieldNames();
        while (ids.hasNext()) {
            // Pages which were not edited go too: the public servers may have an older WAR.
            final String file = "pages/" + ids.next() + ".html";
            final byte[] page = current(file);
            if (page != null) {
                write(published.resolve(file), page);
            }
        }
        if (Files.isDirectory(this.dir.resolve("images"))) {
            try (DirectoryStream<Path> images = Files.newDirectoryStream(this.dir.resolve("images"), "*.{png,jpg,gif,webp}")) {
                for (final Path image : images) {
                    write(published.resolve("images").resolve(image.getFileName()), Files.readAllBytes(image));
                }
            }
        }
        write(published.resolve(NAV), nav);
        LOGGER.info("User Guide editor: published");
        response.setStatus(HttpServletResponse.SC_NO_CONTENT);
    }

    /** Callers hold the lock. Readers see the old file or the new one, never half of it. */
    private void write(final Path target, final byte[] content) throws IOException {
        Files.createDirectories(target.getParent());
        final Path temp = target.resolveSibling("saving.tmp");
        Files.write(temp, content);
        Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
    }

    private void keepOldVersion(final Path file) throws IOException {
        if (Files.isRegularFile(file)) {
            final Path history = Files.createDirectories(this.dir.resolve("history"));
            Files.copy(file, history.resolve(System.currentTimeMillis() + "-" + file.getFileName()),
                    StandardCopyOption.REPLACE_EXISTING);
        }
    }

    /** The edited file or, failing that, the one shipped in the WAR. */
    private byte[] current(final String file) throws IOException {
        if (this.dir != null && Files.isRegularFile(this.dir.resolve(file))) {
            return Files.readAllBytes(this.dir.resolve(file));
        }
        final String shipped = file.startsWith("images/") ? WAR_IMAGES + file.substring("images/".length()) : WAR_GUIDE + file;
        try (InputStream in = this.context.getResourceAsStream(shipped)) {
            return in == null ? null : read(in, MAX_BYTES);
        }
    }

    private boolean isInNav(final String file) throws IOException {
        final byte[] nav = current(NAV);
        return nav != null && this.mapper.readTree(nav).path("pages")
                .has(file.substring("pages/".length(), file.length() - ".html".length()));
    }

    /** The viewer puts ids and source addresses into its HTML. */
    private boolean isValidNav(final byte[] content) {
        final JsonNode nav;
        try {
            nav = this.mapper.readTree(content);
        } catch (final IOException e) {
            return false;
        }
        if (nav == null || !nav.path("pages").isObject() || !nav.path("nav").isArray()
                || !nav.path("pages").has(nav.path("home").asText())) {
            return false;
        }
        final Iterator<Map.Entry<String, JsonNode>> pages = nav.get("pages").fields();
        while (pages.hasNext()) {
            final Map.Entry<String, JsonNode> page = pages.next();
            final JsonNode source = page.getValue().path("source");
            if (!page.getKey().matches(ID) || !page.getValue().path("title").isTextual()
                    || source.isTextual() && !source.asText().matches("(?i)https?://.*")) {
                return false;
            }
        }
        return areValidNodes(nav.get("nav"), nav.get("pages"));
    }

    private boolean areValidNodes(final JsonNode nodes, final JsonNode pages) {
        for (final JsonNode node : nodes) {
            if (!pages.has(node.path("id").asText()) || !areValidNodes(node.path("children"), pages)) {
                return false;
            }
        }
        return true;
    }

    /** Read each time, so that it can be changed without a restart. Null when editing is off. */
    private String password() throws IOException {
        final Path file = this.dir == null ? null : this.dir.resolve("password.txt");
        if (file == null || !Files.isRegularFile(file)) {
            return null;
        }
        final String password = new String(Files.readAllBytes(file), StandardCharsets.UTF_8).trim();
        if (password.length() < MIN_PASSWORD) {
            LOGGER.error("User Guide editor is off: {} needs at least {} characters", file, MIN_PASSWORD);
            return null;
        }
        return password;
    }

    // shortcut: one limit shared by everybody, use one per person if several start to log in often
    private synchronized boolean tooManyFailures() {
        if (System.currentTimeMillis() - this.failureWindow > 60000) {
            this.failureWindow = System.currentTimeMillis();
            this.failures = 0;
        }
        return this.failures >= MAX_FAILURES_PER_MINUTE;
    }

    private synchronized void countFailure() {
        this.failures++;
    }

    private String newToken(final String password) {
        final long now = System.currentTimeMillis();
        for (final Map.Entry<String, Long> session : this.sessions.entrySet()) {
            if (session.getValue() < now) {
                this.sessions.remove(session.getKey());
            }
        }
        final byte[] bytes = new byte[32];
        this.random.nextBytes(bytes);
        final String token = hex(bytes);
        this.sessions.put(sessionKey(token, password), now + SESSION_MS);
        return token;
    }

    /** A header rather than a cookie, so other sites cannot make the browser send it. */
    private boolean isLoggedIn(final HttpServletRequest request, final String password) {
        final String token = request.getHeader("X-UserGuide-Token");
        final Long expiry = token == null || password == null ? null : this.sessions.get(sessionKey(token, password));
        return expiry != null && expiry > System.currentTimeMillis();
    }

    /** Changing the password ends every session, because the key is no longer found. */
    private static String sessionKey(final String token, final String password) {
        return token + hex(sha256(utf8(password)));
    }

    private static String contentType(final String file) {
        if (file.endsWith(".html")) return "text/html;charset=UTF-8";
        if (file.endsWith(".json")) return "application/json;charset=UTF-8";
        if (file.endsWith(".jpg")) return "image/jpeg";
        return "image/" + file.substring(file.lastIndexOf('.') + 1);
    }

    /** Null if there is more than max bytes. */
    private static byte[] read(final InputStream in, final int max) throws IOException {
        final ByteArrayOutputStream out = new ByteArrayOutputStream();
        final byte[] buffer = new byte[8192];
        int n;
        while ((n = in.read(buffer)) != -1) {
            if (out.size() + n > max) {
                return null;
            }
            out.write(buffer, 0, n);
        }
        return out.toByteArray();
    }

    private static byte[] utf8(final String s) {
        return s.getBytes(StandardCharsets.UTF_8);
    }

    private static byte[] sha256(final byte[] bytes) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(bytes);
        } catch (final NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String hex(final byte[] bytes) {
        final StringBuilder sb = new StringBuilder();
        for (final byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    @Override
    public void destroy() {
        // nothing to destroy
    }
}
