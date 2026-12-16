function pathForJSONFiles (urlPart1) {
	var jsonPath =  urlPart1 + "/html/json/";
	if (urlPart1.indexOf("localhost") == -1 && urlPart1.indexOf("127.0.0.1") == -1 && urlPart1.indexOf("test.stepbible.org") == -1) {
		jsonPath += ("STEP_SERVER_VERSION_TOKEN".toLowerCase() !== "step_server_version_token") ? "STEP_SERVER_VERSION_TOKEN/" : "";
	}
	return jsonPath;
}

function loadFile(path) {
    if (path.endsWith(".js")) {
        var fileref = document.createElement("script");
        fileref.setAttribute("type", "text/javascript");
        fileref.setAttribute("src", path);
    } else if (path.endsWith(".css")) {
        var fileref = document.createElement("link");
        fileref.setAttribute("rel", "stylesheet");
        fileref.setAttribute("type", "text/css");
        fileref.setAttribute("href", path);
    }
    else return;
    fileref.async = false;
    document.getElementsByTagName("head")[0].appendChild(fileref);
}
  