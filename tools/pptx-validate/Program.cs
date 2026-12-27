// Checks PPTX files with Microsoft's Open XML validator, which finds most of what
// makes PowerPoint offer to "repair" a file (docs/tech/ppt-generation.md).
//
//   dotnet run --project tools/pptx-validate -- <file or folder>...
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Validation;

var files = args
    .SelectMany(a => Directory.Exists(a) ? Directory.GetFiles(a, "*.pptx") : new[] { a })
    .Order()
    .ToList();
if (files.Count == 0)
{
    Console.Error.WriteLine("No PPTX files to check.");
    return 2;
}

var validator = new OpenXmlValidator(FileFormatVersions.Microsoft365);
var failed = false;
foreach (var file in files)
{
    using var document = PresentationDocument.Open(file, false);
    var errors = validator.Validate(document).ToList();
    Console.WriteLine($"{(errors.Count == 0 ? "ok  " : "FAIL")} {Path.GetFileName(file)}");
    foreach (var e in errors)
        Console.WriteLine($"     {e.Part?.Uri} {e.Path?.XPath}\n       {e.Description}");
    failed |= errors.Count > 0;
}
return failed ? 1 : 0;
