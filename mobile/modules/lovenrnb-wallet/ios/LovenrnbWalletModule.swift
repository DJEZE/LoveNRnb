import ExpoModulesCore
import PassKit
import UIKit

/// Presents Apple's native "Add to Wallet" sheet (PKAddPassesViewController) for .pkpass data
/// that the app downloaded. Never uses the share sheet.
public class LovenrnbWalletModule: Module {
  private var presenter: AddPassPresenter?

  public func definition() -> ModuleDefinition {
    Name("LovenrnbWallet")

    // True when this device can add passes (PKAddPassesViewController is usable).
    Function("canAddPasses") { () -> Bool in
      return PKAddPassesViewController.canAddPasses()
    }

    // True when the pass in `base64` is already in the user's Wallet.
    AsyncFunction("hasPass") { (base64: String) -> Bool in
      guard let pass = LovenrnbWalletModule.makePass(base64) else { return false }
      return PKPassLibrary().containsPass(pass)
    }

    // Opens the pass in the Wallet app.
    AsyncFunction("viewPass") { (base64: String) -> Bool in
      guard let pass = LovenrnbWalletModule.makePass(base64), let url = pass.passURL else { return false }
      return await withCheckedContinuation { cont in
        DispatchQueue.main.async {
          UIApplication.shared.open(url, options: [:]) { ok in cont.resume(returning: ok) }
        }
      }
    }

    // Shows Apple's add-pass screen. Resolves "added" or "cancelled"; rejects if the pass is invalid.
    AsyncFunction("addPass") { (base64: String) -> String in
      guard let pass = LovenrnbWalletModule.makePass(base64) else {
        throw Exception(name: "InvalidPass", description: "The pass data is not a valid .pkpass file")
      }
      guard PKAddPassesViewController.canAddPasses() else {
        throw Exception(name: "CannotAddPasses", description: "This device cannot add passes")
      }
      return await withCheckedContinuation { cont in
        DispatchQueue.main.async {
          guard let controller = PKAddPassesViewController(pass: pass),
                let top = LovenrnbWalletModule.topViewController() else {
            cont.resume(returning: "cancelled")
            return
          }
          let presenter = AddPassPresenter(pass: pass) { [weak self] result in
            self?.presenter = nil
            cont.resume(returning: result)
          }
          self.presenter = presenter
          controller.delegate = presenter
          top.present(controller, animated: true)
        }
      }
    }

    // Apple's own "Add to Apple Wallet" button, drawn by PassKit so it uses the official artwork.
    View(AddPassButtonView.self) {
      Events("onPress")
    }
  }

  static func makePass(_ base64: String) -> PKPass? {
    guard let data = Data(base64Encoded: base64) else { return nil }
    return try? PKPass(data: data)
  }

  static func topViewController() -> UIViewController? {
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
      ?? UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
    var top = scene?.windows.first(where: { $0.isKeyWindow })?.rootViewController ?? scene?.windows.first?.rootViewController
    while let presented = top?.presentedViewController { top = presented }
    return top
  }
}

final class AddPassPresenter: NSObject, PKAddPassesViewControllerDelegate {
  private let pass: PKPass
  private let done: (String) -> Void
  init(pass: PKPass, done: @escaping (String) -> Void) {
    self.pass = pass
    self.done = done
  }
  func addPassesViewControllerDidFinish(_ controller: PKAddPassesViewController) {
    controller.dismiss(animated: true) {
      // The delegate has no "added" flag, so ask Wallet whether the pass is now there.
      self.done(PKPassLibrary().containsPass(self.pass) ? "added" : "cancelled")
    }
  }
}

final class AddPassButtonView: ExpoView {
  let onPress = EventDispatcher()
  private let button = PKAddPassButton(addPassButtonStyle: .black)

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    button.addTarget(self, action: #selector(tapped), for: .touchUpInside)
    addSubview(button)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    button.frame = bounds
  }

  @objc private func tapped() { onPress([:]) }
}
