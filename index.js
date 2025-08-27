const fs = require("fs-extra");
const path = require("path");
const unzipper = require("unzipper");
const fg = require("fast-glob");
const cheerio = require("cheerio");
const TurndownService = require("turndown");
const slugify = require("slugify");

const EPUB_FILE = "./public/cochannhan.epub"; // đổi tên nếu cần
const EXTRACT_DIR = "./tmp_cochannhan";
const OUTPUT_DIR = "./co-chan-nhan";

async function extractEPUB(epubPath, extractTo) {
  await fs.ensureDir(extractTo);
  await fs
    .createReadStream(epubPath)
    .pipe(unzipper.Extract({ path: extractTo }))
    .promise();
  console.log("✅ Giải nén xong");
}

async function processChapters(extractDir) {
  const navFilePath = await fg(["**/nav.xhtml"], {
    cwd: extractDir,
    absolute: true,
  });

  const nav$ = cheerio.load(await fs.readFile(navFilePath[0], "utf8"));

  const listChapterPaths = [];
  nav$("ol li ol li a").each((_, el) => {
    let chapterPath = nav$(el).attr("href");
    if (chapterPath.includes("#")) {
      chapterPath = chapterPath.split("#")[0];
    }
    listChapterPaths.push({
      title: nav$(el).text().trim(),
      slug: slugify(nav$(el).text().trim(), { lower: true, strict: true }),
      path: chapterPath,
    });
  });

  const turndownService = new TurndownService();

  const chapters = [];
  let chapterIndex = 1;

  for (const chapter of listChapterPaths) {
    const raw = await fs.readFile(path.join(extractDir, chapter.path), "utf8");
    const $ = cheerio.load(raw);

    const h1 = $("h1").first();
    const volume = h1.text().trim();

    const title = chapter.title;
    const slug = chapter.slug;
    const id = chapter.slug;
    const bodyContent = $("body").html() || "";
    const contentMarkdown = turndownService.turndown(bodyContent);

    const chapterData = {
      id,
      slug,
      title,
      order: chapterIndex,
      volume,
      content: contentMarkdown.trim(),
    };

    await fs.outputJSON(
      path.join(OUTPUT_DIR, "chapters", `${id}.json`),
      chapterData,
      { spaces: 2 }
    );
    chapters.push({
      id,
      slug,
      title,
      order: chapterIndex,
      volume,
    });

    chapterIndex++;
  }

  await fs.outputJSON(path.join(OUTPUT_DIR, "chapters.json"), chapters, {
    spaces: 2,
  });
  console.log(`✅ Đã xuất ${chapters.length} chương hợp lệ`);
}

async function main() {
  //   await fs.remove(EXTRACT_DIR);
  await fs.ensureDir(OUTPUT_DIR);
  await fs.ensureDir(path.join(OUTPUT_DIR, "chapters"));

  //   await extractEPUB(EPUB_FILE, EXTRACT_DIR);
  await processChapters(EXTRACT_DIR);

  console.log("🎉 Hoàn tất!");
}

main().catch(console.error);
