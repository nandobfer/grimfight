import fs from "fs"

// Resolve both immutable image files on every revalidation of the stable URL.
function serve(r) {
    const root = r.variables.document_root
    const inventory = fs.readFileSync(root + "/offline.json", "utf8")
    const source = fs.readFileSync(root + "/worker-body.js", "utf8")
    r.headersOut["Content-Type"] = "application/javascript; charset=utf-8"
    r.return(200, "const release=" + inventory + ";\n" + source)
}

export default { serve }
