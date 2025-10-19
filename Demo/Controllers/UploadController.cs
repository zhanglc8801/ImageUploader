using Microsoft.AspNetCore.Mvc;

namespace Demo.Controllers
{
    public class UploadController : Controller
    {
        private readonly IWebHostEnvironment _env;
        public UploadController(IWebHostEnvironment env)
        {
            _env = env;
        }
        /// <summary>
        /// 通用上传接口：支持图片和视频，并按日期保存
        /// </summary>
        [HttpPost]
        public async Task<IActionResult> UploadFile(IFormFile file)
        {
            if (file == null || file.Length == 0)
                return Json(new { success = false, message = "没有选择文件" });

            // 检查文件类型
            var ext = Path.GetExtension(file.FileName).ToLower();
            var isImage = new[] { ".jpg", ".jpeg", ".png", ".gif" }.Contains(ext);
            var isVideo = ext == ".mp4";

            if (!isImage && !isVideo)
                return Json(new { success = false, message = "仅支持图片或 MP4 视频上传" });

            // 按日期创建目录
            var today = DateTime.Now.ToString("yyyyMMdd");
            var subFolder = isVideo ? "videos" : "images";
            var uploadDir = Path.Combine(_env.WebRootPath ?? "wwwroot", "upload", subFolder, today);
            if (!Directory.Exists(uploadDir))
                Directory.CreateDirectory(uploadDir);

            var fileName = $"{Guid.NewGuid():N}{ext}";
            var filePath = Path.Combine(uploadDir, fileName);

            // 保存文件
            await using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            var url = $"/upload/{subFolder}/{today}/{fileName}";

            return Json(new { success = true, url, type = isVideo ? "video" : "image" });
        }

        /// <summary>
        /// 删除文件（支持图片和视频）
        /// </summary>
        [HttpPost]
        public IActionResult DeleteFile([FromBody] DeleteRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Url))
                return Json(new { success = false, message = "路径为空" });

            var relativePath = request.Url.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            var fullPath = Path.Combine(_env.WebRootPath ?? "wwwroot", relativePath);

            if (System.IO.File.Exists(fullPath))
            {
                System.IO.File.Delete(fullPath);
                return Json(new { success = true, message = "删除成功" });
            }
            else
            {
                return Json(new { success = false, message = "文件不存在" });
            }
        }

        public class DeleteRequest
        {
            public string Url { get; set; } = string.Empty;
        }
    }
}
