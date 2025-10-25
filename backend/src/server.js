import express from "express";
import morgan from "morgan";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";
import QRCode from "qrcode";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 8080;
const DATA_DIR = "/data/audio"; // mounted host volume in Docker

// Ensure storage directory exists
fs.mkdirSync(DATA_DIR, { recursive: true });

const app = express();

app.use(morgan("dev"));

// Serve static assets (upload page)
app.use(express.static(path.join(__dirname, "../public")));

// Multer setup (memory, we persist to disk ourselves)
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

const mimeToExt = (mime) => {
    const map = {
        "audio/webm": "webm",
        "video/webm": "webm",
        "audio/mpeg": "mp3",
        "audio/mp3": "mp3",
        "audio/mp4": "m4a",
        "video/mp4": "mp4",
        "audio/aac": "aac",
        "audio/wav": "wav",
        "audio/x-wav": "wav",
        "audio/ogg": "ogg",
        "audio/3gpp": "3gp",
        "audio/3gpp2": "3g2"
    };
    return map[mime] || "bin";
};

const extToMime = (ext) => {
    const map = {
        webm: "audio/webm",
        mp3: "audio/mpeg",
        m4a: "audio/mp4",
        mp4: "video/mp4",
        aac: "audio/aac",
        wav: "audio/wav",
        ogg: "audio/ogg",
        "3gp": "audio/3gpp",
        "3g2": "audio/3gpp2"
    };
    return map[ext] || "application/octet-stream";
};

const generateId = () => crypto.randomUUID();

app.get("/api/health", (req, res) => {
    res.json({ ok: true });
});

app.post("/api/upload", upload.single("audio"), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: "Missing file field 'audio'" });
        }
        const id = generateId();
        // Prefer MIME extension, fallback to original filename's extension
        let ext = mimeToExt(req.file.mimetype);
        if (ext === "bin" && req.file.originalname) {
            const maybe = path.extname(req.file.originalname).replace(/^\./, "");
            if (maybe) ext = maybe.toLowerCase();
        }

        const outPath = path.join(DATA_DIR, `${id}.${ext}`);
        await fs.promises.writeFile(outPath, req.file.buffer);

        return res.status(201).json({ id, audioUrl: `/a/${id}` });
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error(err);
        return res.status(500).json({ error: "Upload failed" });
    }
});

// Resolve stored file by id (unknown extension)
async function resolveFileById(id) {
    const entries = await fs.promises.readdir(DATA_DIR);
    for (const name of entries) {
        if (name.startsWith(id + ".")) {
            const full = path.join(DATA_DIR, name);
            const ext = path.extname(name).replace(/^\./, "").toLowerCase();
            return { full, ext };
        }
    }
    return null;
}

app.get("/a/:id", async (req, res) => {
    try {
        const match = await resolveFileById(req.params.id);
        if (!match) return res.status(404).json({ error: "Not found" });

        const stat = await fs.promises.stat(match.full);
        const range = req.headers.range;
        const contentType = extToMime(match.ext);

        if (range) {
            const parts = range.replace(/bytes=/, "").split("-");
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
            if (start >= stat.size || end >= stat.size) {
                res.status(416).set({
                    "Content-Range": `bytes */${stat.size}`
                }).end();
                return;
            }
            const chunkSize = end - start + 1;
            res.writeHead(206, {
                "Content-Range": `bytes ${start}-${end}/${stat.size}`,
                "Accept-Ranges": "bytes",
                "Content-Length": chunkSize,
                "Content-Type": contentType
            });
            fs.createReadStream(match.full, { start, end }).pipe(res);
        } else {
            res.writeHead(200, {
                "Content-Length": stat.size,
                "Content-Type": contentType
            });
            fs.createReadStream(match.full).pipe(res);
        }
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error(err);
        res.status(500).json({ error: "Streaming failed" });
    }
});

// Server-side QR fallback: return PNG for a given absolute or relative URL
app.get("/qr", async (req, res) => {
    try {
        const { url } = req.query;
        if (!url || typeof url !== "string") {
            return res.status(400).json({ error: "Missing url query param" });
        }
        res.type("png");
        const stream = await QRCode.toBuffer(url, { type: "png", width: 220, margin: 1 });
        return res.end(stream);
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error(err);
        return res.status(500).json({ error: "QR generation failed" });
    }
});

app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`voxtag listening on :${PORT}`);
});


