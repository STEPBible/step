package com.tyndalehouse.step.contract;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.google.inject.Guice;
import com.google.inject.Injector;
import com.google.inject.servlet.ServletModule;
import com.google.inject.AbstractModule;
import com.google.inject.Module;
import com.google.inject.util.Modules;
import com.tyndalehouse.step.core.models.ClientSession;
import com.tyndalehouse.step.models.WebSessionImpl;
import java.util.Locale;
import com.tyndalehouse.step.core.guice.StepCoreModule;
import com.tyndalehouse.step.guice.StepWebModule;
import com.tyndalehouse.step.rest.framework.FrontController;
import com.tyndalehouse.step.rest.framework.StepRequest;
import org.crosswire.jsword.book.Books;
import org.junit.AfterClass;
import org.junit.Assume;
import org.junit.BeforeClass;
import org.junit.Test;

import javax.servlet.http.HttpServletRequest;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.lang.reflect.Method;
import java.util.Iterator;
import java.util.Map;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Pins down the server responses the JavaScript front end depends on (passage HTML, notes, cross
 * references, interlinear markup, search results, lexicon entries). Each request below is replayed
 * through the real controllers and compared with a snapshot in {@code src/test/resources/contract}.
 * <p>
 * The point is to notice when a server, XSLT or JSword change alters what the browser receives. Only
 * freely licensed modules are used (KJV, OSHB, LXX_th); tests skip themselves when a module is not
 * installed. To accept an intended change, re-run with {@code -Dstep.snapshots.update=true} and
 * review the diff in git.
 * <p>
 * Snapshots contain Bible text, so they must stay short: a few verses at most.
 */
public class ServerContractTest {
    private static final String UPDATE_PROPERTY = "step.snapshots.update";
    private static final File SNAPSHOT_DIR = new File("src/test/resources/contract");

    private static Injector injector;
    private static FrontController front;
    private static ObjectMapper mapper;

    @BeforeClass
    public static void boot() throws Exception {
        // Only boot (which is slow) on machines that have the modules. Skipped, not failed, elsewhere.
        Assume.assumeTrue("Bible modules are not installed", isInstalled("KJV"));
        System.setProperty("step.development", "false");
        // Production runs without -ea. JSword's FeatureType asserts on feature names it does not know
        // (which STEP's own options include), so mimic production for classes loaded from here on.
        ServerContractTest.class.getClassLoader().setDefaultAssertionStatus(false);
        // The real wiring, except that the per-request ClientSession (which needs a servlet request)
        // is replaced by a fixed English session.
        final Module fixedSession = new AbstractModule() {
            @Override
            protected void configure() {
                final HttpServletRequest request = mock(HttpServletRequest.class);
                bind(ClientSession.class).toInstance(
                        new WebSessionImpl("contract-test", "eng", "127.0.0.1", Locale.ENGLISH, request));
            }
        };
        injector = Guice.createInjector(new StepCoreModule(),
                Modules.override(new StepWebModule()).with(fixedSession), new ServletModule());
        front = injector.getInstance(FrontController.class);
        mapper = new ObjectMapper();
        mapper.enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS);
    }

    @AfterClass
    public static void shutdown() {
        injector = null;
    }

    private static boolean isInstalled(final String... initials) {
        for (final String i : initials) {
            if (Books.installed().getBook(i) == null) {
                return false;
            }
        }
        return true;
    }

    @Test
    public void passagePlainText() throws Exception {
        assertSnapshot("passage-kjv-john-3-16", "bible", "getBibleText", "KJV", "John.3.16");
    }

    @Test
    public void passageWithNotesHeadingsAndVerseNumbers() throws Exception {
        assertSnapshot("passage-kjv-genesis-1-notes", "bible", "getBibleText", "KJV", "Gen.1.1-3", "HVNC");
    }

    @Test
    public void passageWithInterlinear() throws Exception {
        assertSnapshot("passage-kjv-interlinear", "bible", "getBibleText", "KJV", "John.1.1-2", "VETA", "KJV", "INTERLINEAR");
    }

    @Test
    public void passageWithMorphology() throws Exception {
        assertSnapshot("passage-kjv-morphology", "bible", "getBibleText", "KJV", "John.1.1", "VEM");
    }

    @Test
    public void rightToLeftPassage() throws Exception {
        Assume.assumeTrue(isInstalled("OSHB"));
        assertSnapshot("passage-oshb-genesis-1-1", "bible", "getBibleText", "OSHB", "Gen.1.1", "VD");
    }

    @Test
    public void greekPassage() throws Exception {
        Assume.assumeTrue(isInstalled("LXX_th"));
        assertSnapshot("passage-lxx-genesis-1-1", "bible", "getBibleText", "LXX_th", "Gen.1.1", "V");
    }

    @Test
    public void multipleVersionsSideBySide() throws Exception {
        Assume.assumeTrue(isInstalled("OSHB"));
        assertSnapshot("passage-kjv-oshb-interleaved", "bible", "getBibleText", "KJV", "Gen.1.1", "V", "OSHB", "INTERLEAVED");
    }

    @Test
    public void nextAndPreviousChapter() throws Exception {
        assertSnapshot("next-chapter-john-3", "bible", "getNextChapter", "John.3", "KJV");
        assertSnapshot("previous-chapter-john-3", "bible", "getPreviousChapter", "John.3", "KJV");
    }

    @Test
    public void keyInfoAndBookNames() throws Exception {
        assertSnapshot("key-info-john-3-16", "bible", "getKeyInfo", "John.3.16", "KJV", "KJV");
        assertSnapshot("book-names-mar", "bible", "getBibleBookNames", "Mar", "KJV");
    }

    @Test
    public void strongNumbersForPassage() throws Exception {
        assertSnapshot("strongs-and-subjects-john-1-1", "bible", "getStrongNumbersAndSubjects", "KJV", "John.1.1", "en");
    }

    @Test
    public void searchByReference() throws Exception {
        assertSnapshot("search-reference-john-3-16", "search", "masterSearch", "version=KJV|reference=John.3.16");
    }

    @Test
    public void searchByWord() throws Exception {
        assertSnapshot("search-text-love-in-1john-4", "search", "masterSearch",
                "version=KJV|reference=1John.4|text=love");
    }

    @Test
    public void searchByStrongNumber() throws Exception {
        assertSnapshot("search-strong-g25-in-1john-4", "search", "masterSearch",
                "version=KJV|reference=1John.4|strong=G0025");
    }

    @Test
    public void autocompleteBookName() throws Exception {
        assertSnapshot("suggest-mar", "search", "suggest", "Mar", "version=KJV|");
        assertSnapshot("suggest-john-3", "search", "suggest", "John 3", "version=KJV|");
    }

    @Test
    public void lexiconEntry() throws Exception {
        assertSnapshot("quick-info-g25", "module", "getQuickInfo", "KJV", "John.3.16", "G0025", "", "en");
        assertSnapshot("info-g25", "module", "getInfo", "KJV", "John.3.16", "G0025", "", "en");
    }

    @Test
    public void installedModules() throws Exception {
        // only checks the shape (field names) so that other installed modules don't cause churn
        final JsonNode modules = call("bible", "getModules", "true");
        assertNotNull(modules);
        assertSnapshotOfContent("modules-shape", shapeOf(modules));
    }

    // ------------------------------------------------------------------ plumbing

    private JsonNode call(final String controller, final String method, final String... args) throws Exception {
        final StepRequest request = new StepRequest("/rest/" + controller + "/" + method, controller, method, args);
        final Method invoke = FrontController.class.getDeclaredMethod("invokeMethodWithStepRequest", StepRequest.class);
        invoke.setAccessible(true);
        final Object result = invoke.invoke(front, request);
        return normalise(mapper.readTree(mapper.writeValueAsString(result)));
    }

    private void assertSnapshot(final String name, final String controller, final String method, final String... args)
            throws Exception {
        assertSnapshotOfContent(name, call(controller, method, args));
    }

    private void assertSnapshotOfContent(final String name, final JsonNode actual) throws IOException {
        final String actualText = mapper.writerWithDefaultPrettyPrinter().writeValueAsString(actual) + "\n";
        final File file = new File(SNAPSHOT_DIR, name + ".json");
        if (Boolean.getBoolean(UPDATE_PROPERTY)) {
            SNAPSHOT_DIR.mkdirs();
            final Writer w = new OutputStreamWriter(new FileOutputStream(file), "UTF-8");
            try {
                w.write(actualText);
            } finally {
                w.close();
            }
            return;
        }
        if (!file.exists()) {
            throw new AssertionError("No snapshot " + file + ". Run with -D" + UPDATE_PROPERTY + "=true to create it.");
        }
        final InputStream in = new java.io.FileInputStream(file);
        final String expected;
        try {
            expected = new String(readAll(in), "UTF-8");
        } finally {
            in.close();
        }
        assertEquals("Server response changed for " + name
                + " (re-run with -D" + UPDATE_PROPERTY + "=true if intended)", expected, actualText);
    }

    private static byte[] readAll(final InputStream in) throws IOException {
        final java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        final byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    /** Drops values that legitimately vary between runs (timings) and sorts object keys. */
    private static JsonNode normalise(final JsonNode node) {
        if (node.isObject()) {
            final java.util.TreeMap<String, JsonNode> sorted = new java.util.TreeMap<String, JsonNode>();
            final Iterator<Map.Entry<String, JsonNode>> it = node.fields();
            while (it.hasNext()) {
                final Map.Entry<String, JsonNode> e = it.next();
                final String n = e.getKey();
                if (n.startsWith("timeTook") || n.equals("timeTaken") || n.equals("startTime") || n.equals("time")) {
                    continue;
                }
                if ((n.equals("options") || n.equals("selectedOptions")) && e.getValue().isTextual()) {
                    // a set of option letters whose order depends on hashing, not on anything meaningful
                    final char[] letters = e.getValue().asText().toCharArray();
                    java.util.Arrays.sort(letters);
                    sorted.put(n, new ObjectMapper().getNodeFactory().textNode(new String(letters)));
                    continue;
                }
                sorted.put(n, normalise(e.getValue()));
            }
            final ObjectNode out = new ObjectMapper().createObjectNode();
            for (final Map.Entry<String, JsonNode> e : sorted.entrySet()) {
                out.set(e.getKey(), e.getValue());
            }
            return out;
        }
        if (node.isArray()) {
            final ArrayNode out = new ObjectMapper().createArrayNode();
            for (final JsonNode child : node) {
                out.add(normalise(child));
            }
            return out;
        }
        return node;
    }

    /** Reduces a JSON document to its field names and value types. */
    private static JsonNode shapeOf(final JsonNode node) {
        final ObjectMapper m = new ObjectMapper();
        if (node.isObject()) {
            final ObjectNode out = m.createObjectNode();
            final Iterator<Map.Entry<String, JsonNode>> it = node.fields();
            while (it.hasNext()) {
                final Map.Entry<String, JsonNode> e = it.next();
                out.set(e.getKey(), shapeOf(e.getValue()));
            }
            return out;
        }
        if (node.isArray()) {
            final ArrayNode out = m.createArrayNode();
            if (node.size() > 0) {
                out.add(shapeOf(node.get(0)));
            }
            return out;
        }
        return m.getNodeFactory().textNode(node.getNodeType().toString());
    }
}
