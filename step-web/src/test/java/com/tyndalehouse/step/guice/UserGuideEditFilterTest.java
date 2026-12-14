package com.tyndalehouse.step.guice;

import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import javax.servlet.FilterChain;
import javax.servlet.FilterConfig;
import javax.servlet.ReadListener;
import javax.servlet.ServletContext;
import javax.servlet.ServletInputStream;
import javax.servlet.ServletOutputStream;
import javax.servlet.WriteListener;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.mockito.Matchers.any;
import static org.mockito.Matchers.anyInt;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Logging in, saving and serving User Guide pages.
 */
public class UserGuideEditFilterTest {
    private static final String PASSWORD = "a-long-enough-password";
    private static final String PAGE = UserGuideEditFilter.LIVE_URL + "pages/home.html";
    private static final String NAV = UserGuideEditFilter.LIVE_URL + "j_userGuide_nav.json";
    private static final String NAV_JSON = "{\"home\":\"home\",\"nav\":[{\"id\":\"home\",\"title\":\"H\"}],"
            + "\"pages\":{\"home\":{\"title\":\"H\",\"source\":null}}}";
    private static final String WAR = "/html/json/J_AppsJson/J_UserGuide/";
    private static final int PASSED_ON = -1; // not ours: left to the web app

    @Rule
    public TemporaryFolder temp = new TemporaryFolder();
    private Path dir;
    private UserGuideEditFilter filter;
    private FilterConfig config;
    private String body;

    @Before
    public void setUp() throws Exception {
        this.dir = this.temp.newFolder("guide", "step-web").toPath();
        Files.write(this.dir.resolve("password.txt"), (PASSWORD + "\n").getBytes("UTF-8"));

        final ServletContext context = mock(ServletContext.class);
        when(context.getRealPath("/")).thenReturn(new File(this.temp.getRoot(), "step-web").getPath());
        when(context.getResourceAsStream(any(String.class))).thenAnswer(i -> {
            final Object path = i.getArguments()[0];
            return path.equals(WAR + "j_userGuide_nav.json") ? stream(NAV_JSON) : path.equals(WAR + "pages/home.html") ? stream("shipped") : null;
        });
        this.config = mock(FilterConfig.class);
        when(this.config.getServletContext()).thenReturn(context);
        this.filter = new UserGuideEditFilter(this.dir.getParent().toString());
        this.filter.init(config);
    }

    @Test
    public void savesAndServesAPageWithoutLosingTheOldOne() throws Exception {
        final String token = login();
        assertEquals(200, call("GET", PAGE, "", null, null));
        assertEquals("shipped", this.body);
        assertEquals(204, call("PUT", PAGE, "first", token, hash("shipped")));
        assertEquals(204, call("PUT", PAGE, "second", token, hash("first")));
        assertEquals(200, call("GET", PAGE, "", null, null));
        assertEquals("second", this.body);
        assertEquals(1, this.dir.resolve("history").toFile().list().length);
    }

    @Test
    public void publishesOnlyWhenAsked() throws Exception {
        final String token = login();
        final String image = "images/0123456789abcdef.png";
        assertEquals(204, call("PUT", PAGE, "edited", token, hash("shipped")));
        assertEquals(204, call("PUT", UserGuideEditFilter.LIVE_URL + image, "png", token, null));
        assertFalse(Files.exists(this.dir.resolve("published")));
        assertEquals(401, call("POST", UserGuideEditFilter.LIVE_URL + "publish", "", null, null));
        assertEquals(204, call("POST", UserGuideEditFilter.LIVE_URL + "publish", "", token, null));
        final Path published = this.dir.resolve("published");
        assertEquals("edited", new String(Files.readAllBytes(published.resolve("pages/home.html")), "UTF-8"));
        assertEquals(NAV_JSON, new String(Files.readAllBytes(published.resolve("j_userGuide_nav.json")), "UTF-8"));
        assertTrue(Files.exists(published.resolve(image)));
        assertEquals(3, published.toFile().list().length);
    }

    @Test
    public void servesTheShippedGuideWhenNotConfigured() throws Exception {
        this.filter = new UserGuideEditFilter(null);
        this.filter.init(this.config);
        assertEquals(200, call("GET", PAGE, "", null, null));
        assertEquals("shipped", this.body);
        assertEquals(401, call("PUT", PAGE, "x", null, hash("shipped")));
        assertEquals(404, call("GET", UserGuideEditFilter.LIVE_URL + "pages/none.html", "", null, null));
    }

    @Test
    public void refusesWithoutALogin() throws Exception {
        assertEquals(401, call("PUT", PAGE, "x", null, hash("shipped")));
        assertEquals(401, call("PUT", PAGE, "x", "made-up", hash("shipped")));
        assertEquals(401, call("DELETE", PAGE, "", null, null));
        assertEquals(403, call("POST", UserGuideEditFilter.LIVE_URL + "session", "wrong", null, null));
        assertFalse(Files.exists(this.dir.resolve("pages")));
    }

    @Test
    public void limitsWrongPasswords() throws Exception {
        for (int i = 0; i < 10; i++) {
            assertEquals(403, call("POST", UserGuideEditFilter.LIVE_URL + "session", "wrong", null, null));
        }
        assertEquals(429, call("POST", UserGuideEditFilter.LIVE_URL + "session", PASSWORD, null, null));
    }

    @Test
    public void refusesToOverwriteSomebodyElsesChanges() throws Exception {
        final String token = login();
        assertEquals(204, call("PUT", PAGE, "theirs", token, hash("shipped")));
        assertEquals(409, call("PUT", PAGE, "mine", token, hash("shipped")));
        assertEquals(409, call("PUT", NAV, NAV_JSON, token, null));
        assertEquals(204, call("PUT", UserGuideEditFilter.LIVE_URL + "pages/new.html", "x", token, null));
    }

    @Test
    public void refusesABadMenu() throws Exception {
        final String token = login();
        for (final String bad : new String[]{"", "{", "{}", NAV_JSON.replace("{\"id\":\"home\"", "{\"id\":\"'><img>\""),
                NAV_JSON.replace("null", "\"javascript:alert(1)\"")}) {
            assertEquals(bad, 400, call("PUT", NAV, bad, token, hash(NAV_JSON)));
        }
        assertEquals(204, call("PUT", NAV, NAV_JSON, token, hash(NAV_JSON)));
    }

    @Test
    public void neverReachesOtherFiles() throws Exception {
        final String token = login();
        for (final String name : new String[]{"password.txt", "../password.txt", "pages/../password.txt",
                "pages/..%2fpassword.txt", "history/1-home.html", "published/pages/home.html", "pages/x.jsp"}) {
            assertEquals(name, PASSED_ON, call("GET", UserGuideEditFilter.LIVE_URL + name, "", token, null));
            assertEquals(name, PASSED_ON, call("PUT", UserGuideEditFilter.LIVE_URL + name, "x", token, null));
        }
        assertEquals(PASSWORD, new String(Files.readAllBytes(this.dir.resolve("password.txt")), "UTF-8").trim());
    }

    @Test
    public void changingThePasswordEndsTheSessions() throws Exception {
        final String token = login();
        Files.write(this.dir.resolve("password.txt"), "another-long-password".getBytes("UTF-8"));
        assertEquals(401, call("PUT", PAGE, "x", token, hash("shipped")));
        assertEquals(403, call("POST", UserGuideEditFilter.LIVE_URL + "session", PASSWORD, null, null));
        assertEquals(200, call("POST", UserGuideEditFilter.LIVE_URL + "session", "another-long-password", null, null));
    }

    @Test
    public void isOffWithoutAGoodPassword() throws Exception {
        final String token = login();
        Files.write(this.dir.resolve("password.txt"), "short".getBytes("UTF-8"));
        assertEquals(404, call("POST", UserGuideEditFilter.LIVE_URL + "session", "short", null, null));
        assertEquals(401, call("PUT", PAGE, "x", token, hash("shipped")));
        call("GET", UserGuideEditFilter.LIVE_URL + "session", "", token, null);
        assertEquals("{\"enabled\":false,\"loggedIn\":false}", this.body);
    }

    private String login() throws Exception {
        assertEquals(200, call("POST", UserGuideEditFilter.LIVE_URL + "session", PASSWORD, null, null));
        assertTrue(this.body, this.body.matches("\\{\"enabled\":true,\"loggedIn\":true,\"token\":\"[0-9a-f]{64}\"}"));
        return this.body.replaceAll(".*\"token\":\"|\"}", "");
    }

    /** Returns the status, and leaves the response in this.body. */
    private int call(final String method, final String path, final String content, final String token,
                     final String baseHash) throws Exception {
        final int[] status = {200};
        final HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getContextPath()).thenReturn("");
        when(request.getRequestURI()).thenReturn(path);
        when(request.getMethod()).thenReturn(method);
        when(request.getHeader("X-UserGuide-Token")).thenReturn(token);
        when(request.getHeader("X-Base-Hash")).thenReturn(baseHash);
        when(request.getInputStream()).thenReturn(stream(content));

        final HttpServletResponse response = mock(HttpServletResponse.class);
        final StringWriter text = new StringWriter();
        final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        when(response.getWriter()).thenReturn(new PrintWriter(text, true));
        when(response.getOutputStream()).thenReturn(new ServletOutputStream() {
            @Override
            public void write(final int b) {
                bytes.write(b);
            }

            @Override
            public boolean isReady() {
                return true;
            }

            @Override
            public void setWriteListener(final WriteListener listener) {
            }
        });
        doAnswer(i -> status[0] = (Integer) i.getArguments()[0]).when(response).sendError(anyInt());
        doAnswer(i -> status[0] = (Integer) i.getArguments()[0]).when(response).setStatus(anyInt());
        final FilterChain chain = (req, res) -> status[0] = PASSED_ON;

        this.filter.doFilter(request, response, chain);
        this.body = text.toString() + bytes.toString("UTF-8");
        return status[0];
    }

    private static ServletInputStream stream(final String content) throws Exception {
        final ByteArrayInputStream in = new ByteArrayInputStream(content.getBytes("UTF-8"));
        return new ServletInputStream() {
            @Override
            public int read() {
                return in.read();
            }

            @Override
            public boolean isFinished() {
                return in.available() == 0;
            }

            @Override
            public boolean isReady() {
                return true;
            }

            @Override
            public void setReadListener(final ReadListener listener) {
            }
        };
    }

    private static String hash(final String content) throws Exception {
        final StringBuilder sb = new StringBuilder();
        for (final byte b : MessageDigest.getInstance("SHA-256").digest(content.getBytes("UTF-8"))) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }
}
