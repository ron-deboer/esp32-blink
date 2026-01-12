import "dotenv/config";
import fs from "fs";
import { execSync } from "child_process";
import OpenAI from "openai";

const MODEL = "gpt-4o-mini";        // stable coding model
const FSD_FILE = "blink-FSD.txt";
const OUTPUT_FILE = "blink.ino";
const FQBN = "esp32:esp32:esp32c3";
const SERIAL_PORT = process.env.SERIAL_PORT;

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ---- READ FSD ----
const fsd = fs.readFileSync(FSD_FILE, "utf8");

// ---- PROMPT ----
const systemPrompt = `
You are a software implementation engine.

Rules:
- The Function Specification Document (FSD) is the single source of truth.
- Do not invent features not explicitly defined in the FSD.
- Generate production-ready Arduino C++ code.
- Output ONLY the complete source code.
- Do not include explanations or markdown.
`;

const userPrompt = `
Here is the Function Specification Document:

<fsd>
${fsd}
</fsd>

Task:
Generate the complete Arduino source file that fully implements
the specification.

Output:
- Return ONLY the contents of ${OUTPUT_FILE}
- No commentary
`;

// ---- GENERATE CODE ----
async function generateCode() {
    console.log("🔹 Generating code from FSD...");
    const response = await client.chat.completions.create({
        model: MODEL,
        messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
        ],
        temperature: 0,
        max_tokens: 800,
    });

    const code = response.choices[0].message.content.trim();

    if (!code.includes("setup()") || !code.includes("loop()")) {
        throw new Error("Generated code does not appear to be a valid Arduino sketch.");
    }

    fs.writeFileSync(OUTPUT_FILE, code, "utf8");
    console.log(`✅ ${OUTPUT_FILE} generated successfully`);
}

// ---- COMPILE AND UPLOAD ----
function compileAndUpload() {
    try {
        console.log("🔹 Compiling sketch...");
        execSync(`arduino-cli compile --fqbn ${FQBN} .`, { stdio: "inherit" });

        console.log("🔹 Compilation successful! Uploading...");
        execSync(`arduino-cli upload -p ${SERIAL_PORT} --fqbn ${FQBN} .`, { stdio: "inherit" });

        console.log("✅ Upload successful!");
    } catch (err) {
        console.error("❌ Compile or upload failed:");
        console.error(err.message);
        process.exit(1);
    }
}

// ---- GIT COMMIT & PUSH ----
function gitCommitAndPush(message = "AI-generated update") {
    try {
        console.log("🔹 Committing and pushing to GitHub...");
        const repoWithToken = process.env.GITHUB_REPO.replace(
            "https://",
            `https://${process.env.GITHUB_TOKEN}@`
        );

        execSync("git add .", { stdio: "inherit" });
        execSync(`git commit -m "${message}"`, { stdio: "inherit" });
        execSync(`git push ${repoWithToken} HEAD`, { stdio: "inherit" });

        console.log("✅ Project pushed to GitHub successfully!");
    } catch (err) {
        console.error("❌ Git push failed:");
        console.error(err.message);
    }
}

// ---- RUN EVERYTHING ----
async function main() {
    try {
        await generateCode();
        compileAndUpload();
        gitCommitAndPush("AI-generated blink update");
    } catch (err) {
        console.error("❌ Generation pipeline failed:");
        console.error(err.message);
        process.exit(1);
    }
}

main();
