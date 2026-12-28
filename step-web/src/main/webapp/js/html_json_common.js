function pathForJSONFiles (urlPart1) {
	var jsonPath =  urlPart1 + "/html/json/";
    // STEP_SERVER_VERSION_TOKEN is replace with the version number (e.g.: 26.12.4) with
    // com.google.code.maven-replacer-plugin at step-web/pom.xml
	if ((urlPart1.indexOf("www.stepbible.org") > -1 || urlPart1.indexOf("//stepbible.org") > -1) &&
        ("STEP_SERVER_VERSION_TOKEN".toLowerCase() !== "step_server_version_token"))
            jsonPath += "STEP_SERVER_VERSION_TOKEN/";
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

function loadJsCssForHTML(urlPart1) {
    loadFile(urlPart1 + "/css/bootstrap.css");
    loadFile(urlPart1 + "/css/bootstrap-theme.min.css");
    loadFile(urlPart1 + "/css/select2.css");
    loadFile(urlPart1 + "/css/select2-bootstrap.css");
    loadFile(urlPart1 + "/scss/step-template.css");
    loadFile(urlPart1 + "/international/en.js");
    loadFile(urlPart1 + '/libs/jquery-3.7.1.min.js');
    loadFile(urlPart1 + "/libs/underscore-min.js");
    loadFile(urlPart1 + "/libs/bootstrap.min.js");
    loadFile(urlPart1 + "/libs/backbone.js");
    loadFile(urlPart1 + "/libs/backbone.localStorage.js");
    loadFile(urlPart1 + "/js/backbone/models/model_settings.js");
    loadFile(urlPart1 + "/js/step_constants.js");
    loadFile(urlPart1 + "/js/html_json_common.js");
    loadFile(urlPart1 + "/js/passage_selection.js");
    loadFile(urlPart1 + "/js/search_selection.js");
}

function checkJQueryAndCallSetupTable(urlPart1) {
    if (typeof jQuery == 'undefined') {
        loadJsCssForHTML(urlPart1);
        // Poll for jQuery to come into existance
        var checkReady = function(callback) {
            if (window.jQuery) {
                callback(jQuery);
            }
            else {
                window.setTimeout(function() { checkReady(callback); }, 200);
            }
        };
        // Start polling...
        checkReady(function($) {
            $(function() {
                setupTable(urlPart1);
            });
        });
    }
    else setupTable(urlPart1);
}

function handleKeyboardInput(e) {
	var userInput = $('textarea#userTextInput').val();
	if ((userInput.slice(-1) === "\n") || (e.originalEvent.inputType === "insertLineBreak")) {
		userInput = userInput.replace(/[\n\r]/g, '').replace(/\t/g, ' ').replace(/\s\s+/g, ' ').replace(/^\s+/g, '');
		$('textarea#userTextInput').val(userInput);
	}
	if ((typeof userInput !== "string") || (userInput.length = 0)) {
		$("tr").show();
	}
	else {
		$("#tb_body").find("tr").hide();
		var re = new RegExp(userInput, "i");
        $("tr").filter(function () { 
            return re.test($(this).find(".tb_col1").text()) ||
                   re.test($(this).find(".tb_col2").text());
        }).show();
	}
}