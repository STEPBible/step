/******************************************************************************/
/* STEPBible User Guide -- where the editor reads and writes pages.

   The guide lives in git, so the editor simply edits the files of a local
   checkout: the user picks the folder once (File System Access API, available
   in Edge and Chrome, works offline) and Save writes

     html/json/J_AppsJson/J_UserGuide/pages/<id>.html
     html/json/J_AppsJson/J_UserGuide/j_userGuide_nav.json
     images/J_AppsImages/J_UserGuide/<hash>.<ext>

   The user then commits with git as usual.  The chosen folder may be the
   step-web folder itself, the webapp folder of the STEP source
   (src/main/webapp) or the root of the repository: we look for the guide
   inside it.

   Where the server allows editing (UserGuideEditFilter.java), there is no
   folder: the user logs in and Save changes the live guide.

   Otherwise, without a folder, pages are read from the web server (read-only).
*/

/******************************************************************************/
'use strict';

const _GUIDE_DIR = ['html', 'json', 'J_AppsJson', 'J_UserGuide'];
const _IMAGE_DIR = ['images', 'J_AppsImages', 'J_UserGuide'];
const _NAV_FILE = 'j_userGuide_nav.json';
const _CANDIDATE_ROOTS = [[], ['src', 'main', 'webapp'], ['step-web'], ['step-web', 'src', 'main', 'webapp'], ['step', 'step-web', 'src', 'main', 'webapp']];
const _DB = 'jUserGuideEditor', _STORE = 'handles';
// The guide as the server shows it, edits included (UserGuideEditFilter.java).
const _LIVE_URL = new URL('live/', import.meta.url).pathname;
const _SESSION_URL = _LIVE_URL + 'session';
const _TOKEN = 'jUserGuideToken'; // localStorage; the viewer shows "Edit this page" when it is there.


/******************************************************************************/
/* Remembering the folder between visits (handles can be stored in IndexedDB). */

function _db ()
{
    return new Promise((resolve, reject) => {
	const req = indexedDB.open(_DB, 1);
	req.onupgradeneeded = () => req.result.createObjectStore(_STORE);
	req.onsuccess = () => resolve(req.result);
	req.onerror = () => reject(req.error);
    });
}

async function _remember (handle)
{
    try
    {
	const db = await _db();
	db.transaction(_STORE, 'readwrite').objectStore(_STORE).put(handle, 'root');
    }
    catch (e) { /* Not essential. */ }
}

async function _recall ()
{
    try
    {
	const db = await _db();
	return await new Promise(resolve => {
	    const req = db.transaction(_STORE).objectStore(_STORE).get('root');
	    req.onsuccess = () => resolve(req.result || null);
	    req.onerror = () => resolve(null);
	});
    }
    catch (e) { return null; }
}


/******************************************************************************/
async function _dir (base, parts, create = false)
{
    let d = base;
    for (const p of parts)
	d = await d.getDirectoryHandle(p, { create: create });
    return d;
}


/******************************************************************************/
async function _sha256 (bytes)
{
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(b => b.toString(16).padStart(2, '0')).join('');
}


/******************************************************************************/
class _ClassJUserGuideRepo
{
    /**************************************************************************/
    constructor ()
    {
	this.root = null;          // The webapp root (contains html/, images/ ...).
	this.pickedName = '';      // Name of the folder the user chose.
	this.pendingHandle = null; // Remembered folder needing permission again.
	this.server = false;       // Does the server itself take the changes?
	this._token = null;        // Set once logged in to the server.
	this._hashes = new Map();  // URL -> hash of the version we read.
    }

    get canWrite () { return this.server ? !!this._token : !!this.root; }
    get supported () { return this.server || 'showDirectoryPicker' in window; }


    /**************************************************************************/
    /**************************************************************************/
    /**                                                                      **/
    /**                               Server                                 **/
    /**                                                                      **/
    /**************************************************************************/
    /**************************************************************************/

    /**************************************************************************/
    async _checkServer ()
    {
	const token = localStorage.getItem(_TOKEN);
	const r = await fetch(_SESSION_URL, { cache: 'no-store', headers: token ? { 'X-UserGuide-Token': token } : {} });
	if (!r.ok) return;
	const session = await r.json();
	this.server = session.enabled;
	if (session.loggedIn) this._token = token; else localStorage.removeItem(_TOKEN);
    }


    /**************************************************************************/
    /* Throws Error('password') or Error('tooMany'). */

    async login (password)
    {
	const r = await fetch(_SESSION_URL, { method: 'POST', body: password });
	if (!r.ok) throw new Error(r.status === 403 ? 'password' : r.status === 429 ? 'tooMany' : r.status + ' ' + r.statusText);
	this._token = (await r.json()).token;
	localStorage.setItem(_TOKEN, this._token);
    }


    /**************************************************************************/
    async _fetchText (url)
    {
	const r = await fetch(url, { cache: 'no-cache' });
	if (!r.ok) throw new Error(r.status + ' ' + r.statusText);
	const bytes = await r.arrayBuffer();
	if (this.server) this._hashes.set(url, await _sha256(bytes));
	return new TextDecoder().decode(bytes);
    }


    /**************************************************************************/
    /* Throws Error('login') if the session has expired, Error('conflict') if
       somebody else changed the file since we read it. */

    async _send (method, url, content)
    {
	const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
	const r = await fetch(url, { method: method, body: bytes, headers: { 'X-UserGuide-Token': this._token || '', 'X-Base-Hash': this._hashes.get(url) || '' } });
	if (r.status === 401)
	{
	    this._token = null;
	    localStorage.removeItem(_TOKEN);
	    throw new Error('login');
	}
	if (r.status === 409) throw new Error('conflict');
	if (!r.ok) throw new Error(r.status + ' ' + r.statusText);
	if (method === 'PUT') this._hashes.set(url, await _sha256(bytes)); else this._hashes.delete(url);
    }


    /**************************************************************************/
    /* Hands the whole guide, as it is now, to the public servers. */

    async publish ()
    {
	await this._send('POST', _LIVE_URL + 'publish', '');
    }


    /**************************************************************************/
    /* On start-up: reuse the folder chosen last time if the browser still
       allows it without asking; otherwise remember it so that the user can
       reconnect with a single click. */

    async restore ()
    {
	await this._checkServer();
	if (this.server || !this.supported) return false;
	const handle = await _recall();
	if (!handle) return false;
	const permission = await handle.queryPermission({ mode: 'readwrite' });
	if (permission === 'granted')
	    return this._useFolder(handle);
	this.pendingHandle = handle;
	return false;
    }


    /**************************************************************************/
    /* Must be called from a click. */

    async reconnect ()
    {
	const handle = this.pendingHandle;
	if (!handle) return this.choose();
	if (await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') return false;
	this.pendingHandle = null;
	return this._useFolder(handle);
    }


    /**************************************************************************/
    /* Must be called from a click.  Throws Error('notFound') if the folder
       does not contain the guide. */

    async choose ()
    {
	const handle = await window.showDirectoryPicker({ id: 'stepbible-guide', mode: 'readwrite' });
	return this._useFolder(handle);
    }


    /**************************************************************************/
    async _useFolder (handle)
    {
	for (const candidate of _CANDIDATE_ROOTS)
	{
	    try
	    {
		const root = await _dir(handle, candidate);
		const guide = await _dir(root, _GUIDE_DIR);
		await guide.getFileHandle(_NAV_FILE);
		this.root = root;
		this.pickedName = handle.name;
		await _remember(handle);
		return true;
	    }
	    catch (e) { /* Try the next candidate. */ }
	}
	throw new Error('notFound');
    }


    /**************************************************************************/
    /**************************************************************************/
    /**                                                                      **/
    /**                               Reading                                **/
    /**                                                                      **/
    /**************************************************************************/
    /**************************************************************************/

    /**************************************************************************/
    async readNav ()
    {
	if (this.root)
	    return JSON.parse(await this._readText(_GUIDE_DIR, _NAV_FILE));
	return JSON.parse(await this._fetchText(_LIVE_URL + _NAV_FILE));
    }


    /**************************************************************************/
    async readPage (id)
    {
	if (this.root)
	{
	    try { return await this._readText(_GUIDE_DIR.concat(['pages']), id + '.html'); }
	    catch (e) { return ''; }
	}
	try { return await this._fetchText(_LIVE_URL + 'pages/' + encodeURIComponent(id) + '.html'); }
	catch (e)
	{
	    if (this.server) throw e; // An empty page could be saved over the real one.
	    return '';
	}
    }


    /**************************************************************************/
    async _readText (dirParts, name)
    {
	const dir = await _dir(this.root, dirParts);
	const file = await (await dir.getFileHandle(name)).getFile();
	return file.text();
    }


    /**************************************************************************/
    /* Images in the repo are shown from the folder too (the web server may be
       an older installed copy which does not have them yet). */

    async imageObjectUrl (src)
    {
	if (!this.root || !src.startsWith('/images/J_AppsImages/J_UserGuide/')) return null;
	try
	{
	    const dir = await _dir(this.root, _IMAGE_DIR);
	    const file = await (await dir.getFileHandle(src.split('/').pop())).getFile();
	    return URL.createObjectURL(file);
	}
	catch (e) { return null; }
    }


    /**************************************************************************/
    /**************************************************************************/
    /**                                                                      **/
    /**                               Writing                                **/
    /**                                                                      **/
    /**************************************************************************/
    /**************************************************************************/

    /**************************************************************************/
    async _write (dirParts, name, content)
    {
	const dir = await _dir(this.root, dirParts, true);
	const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
	await writable.write(content);
	await writable.close();
    }


    /**************************************************************************/
    async writePage (id, html)
    {
	if (this.server) return this._send('PUT', _LIVE_URL + 'pages/' + id + '.html', html);
	await this._write(_GUIDE_DIR.concat(['pages']), id + '.html', html);
    }


    /**************************************************************************/
    async deletePage (id)
    {
	if (this.server) return this._send('DELETE', _LIVE_URL + 'pages/' + id + '.html');
	const dir = await _dir(this.root, _GUIDE_DIR.concat(['pages']));
	try { await dir.removeEntry(id + '.html'); } catch (e) { /* Already gone. */ }
    }


    /**************************************************************************/
    /* Same layout as tools/build_userguide.py writes (indent 1, final newline)
       so that git diffs stay small. */

    async writeNav (nav)
    {
	const json = JSON.stringify(nav, null, 1) + '\n';
	if (this.server) return this._send('PUT', _LIVE_URL + _NAV_FILE, json);
	await this._write(_GUIDE_DIR, _NAV_FILE, json);
    }


    /**************************************************************************/
    /* Stores an image given as a data: URL; returns its site URL.  Files are
       named after their content, so saving the same picture twice is harmless. */

    async writeImage (dataUrl)
    {
	const m = dataUrl.match(/^data:image\/(png|jpe?g|gif|webp);base64,(.*)$/s);
	if (!m) throw new Error('bad image');
	const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
	const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', bytes))).slice(0, 8)
	      .map(b => b.toString(16).padStart(2, '0')).join('');
	const name = hash + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]);
	if (this.server)
	{
	    await this._send('PUT', _LIVE_URL + 'images/' + name, bytes);
	    return _LIVE_URL + 'images/' + name;
	}
	await this._write(_IMAGE_DIR, name, bytes);
	return '/' + _IMAGE_DIR.join('/') + '/' + name;
    }
}

export const JUserGuideRepo = new _ClassJUserGuideRepo();
