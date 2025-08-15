#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { program } = require('commander');

const SUPPORTED_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

program
  .option('-i, --input <path>', '指定图片或目录路径')
  .option('-t, --type <ext>', '图片类型（jpg、png、webp、all，默认 all）', 'all')
  .option('-q, --quality <number>', '压缩质量（1-100），默认是80', '80')
  .option('-o, --output <dir>', '输出目录，默认是 input/compressed', '')
  .addHelpText('after', `
示例用法：
  sharp-image -i ./images                  # 压缩 images 下所有支持的图片
  sharp-image -i ./images -t jpg -q 70     # 压缩 jpg 图片，质量为 70
  sharp-image -i ./photo.jpg -q 60         # 压缩单张图片，质量为 60
  sharp-image --help                       # 显示帮助信息
`);

program.parse(process.argv);

const options = program.opts();
const inputPath = options.input;
const quality = parseInt(options.quality) || 80;

if (!inputPath) {
  console.error('❌ 请提供图片或文件夹路径（使用 -i 参数）');
  process.exit(1);
}

if (!fs.existsSync(inputPath)) {
  console.error('❌ 指定的路径不存在');
  process.exit(1);
}

const inputStat = fs.statSync(inputPath);
const outputDir = options.output || path.join(inputPath, 'compressed');
const extFilter = options.type.toLowerCase() !== 'all' ? `.${options.type.toLowerCase()}` : null;

if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

function shouldCompress(file) {
  const ext = path.extname(file).toLowerCase();
  return SUPPORTED_EXT.includes(ext) && (!extFilter || ext === extFilter);
}

// 统计数据
let stats = {
  count: 0,
  originalTotal: 0,
  compressedTotal: 0
};

async function compressImage(inputFile, outputFile) {
  const ext = path.extname(inputFile).toLowerCase();
  try {
    const origSize = fs.statSync(inputFile).size;

    const image = sharp(inputFile);
    let pipeline;

    if (ext === '.jpg' || ext === '.jpeg') {
      pipeline = image.jpeg({ quality });
    } else if (ext === '.png') {
      pipeline = image.png({ quality });
    } else if (ext === '.webp') {
      pipeline = image.webp({ quality });
    } else {
      console.log(`⚠️ 不支持的文件类型：${ext}`);
      return;
    }

    await pipeline.toFile(outputFile);
    const compSize = fs.statSync(outputFile).size;

    // 更新统计
    stats.count += 1;
    stats.originalTotal += origSize;
    stats.compressedTotal += compSize;

    const saved = origSize - compSize;
    const savedPercent = ((saved / origSize) * 100).toFixed(1);

    console.log(`✅ ${path.basename(inputFile)}：${(origSize / 1024).toFixed(1)}KB → ${(compSize / 1024).toFixed(1)}KB（节省 ${savedPercent}%）`);
  } catch (err) {
    console.error(`❌ 压缩失败: ${inputFile}`, err.message);
  }
}

function walkDir(dir, callback) {
  fs.readdirSync(dir).forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      // 跳过输出目录
      if (path.resolve(fullPath).startsWith(path.resolve(outputDir))) return;
      walkDir(fullPath, callback);
    } else {
      callback(fullPath);
    }
  });
}

(async () => {
  const start = Date.now();

  if (inputStat.isFile()) {
    if (shouldCompress(inputPath)) {
      const outputFile = path.join(outputDir, path.basename(inputPath));
      await compressImage(inputPath, outputFile);
    } else {
      console.log('❌ 文件类型不支持或不匹配过滤器');
    }
  } else if (inputStat.isDirectory()) {
    const files = [];
    walkDir(inputPath, (file) => {
      if (shouldCompress(file)) files.push(file);
    });

    for (const file of files) {
      const relative = path.relative(inputPath, file);
      const outputFile = path.join(outputDir, relative);
      const outputSubdir = path.dirname(outputFile);
      fs.mkdirSync(outputSubdir, { recursive: true });
      await compressImage(file, outputFile);
    }
  }

  const end = Date.now();
  const duration = end - start;
  const savedBytes = stats.originalTotal - stats.compressedTotal;
  const savedPercent = stats.originalTotal > 0
    ? ((savedBytes / stats.originalTotal) * 100).toFixed(1)
    : 0;

  console.log('\n📊 压缩统计：');
  console.log(`   图片数量：${stats.count}`);
  console.log(`   原始大小：${(stats.originalTotal / 1024 / 1024).toFixed(2)} MB`);
  console.log(`   压缩后大小：${(stats.compressedTotal / 1024 / 1024).toFixed(2)} MB`);
  console.log(`   节省空间：${(savedBytes / 1024 / 1024).toFixed(2)} MB（${savedPercent}%）`);
  console.log(`   总耗时：${(duration / 1000).toFixed(2)} 秒`);
})();


// sharp使用示例
// const sharp = require('sharp');

// sharp('input.jpg')
//   .resize(800, 600)       // 缩放到800x600
//   .jpeg({ quality: 80 })  // 设置JPEG质量
//   .toFile('output.jpg')   // 输出文件
//   .then(() => {
//     console.log('图片处理完成');
//   })
//   .catch(err => {
//     console.error('处理失败', err);
//   });
