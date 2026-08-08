import ExpoModulesCore

public class DocScannerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DocScanner")

    AsyncFunction("setValueAsync") { (value: String) in
    }

    View(DocScannerView.self) {
      Events("onTap")
    }
  }
}
