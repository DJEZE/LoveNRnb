import ExpoModulesCore
import ProximityReader
import UIKit

/// Shows Apple's own "how to accept contactless payments" education screens for Tap to Pay on iPhone.
/// Apple's ProximityReaderDiscovery API only exists on iOS 18 and later; older systems get "unsupported"
/// and the JS side shows LoveNRnB's own in-app version instead.
public class TapToPayEducationModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TapToPayEducation")

    // True on iOS 18+, where Apple provides the official education content.
    Function("isSupported") { () -> Bool in
      if #available(iOS 18.0, *) { return true }
      return false
    }

    // Resolves "presented" after the staff member closes Apple's screens,
    // "unsupported" below iOS 18, or "unavailable" if Apple's content could not be shown.
    AsyncFunction("presentEducation") { () -> String in
      if #available(iOS 18.0, *) {
        return await TapToPayEducationModule.present()
      }
      return "unsupported"
    }
  }

  @available(iOS 18.0, *)
  @MainActor
  private static func present() async -> String {
    guard let top = topViewController() else { return "unavailable" }
    do {
      let discovery = ProximityReaderDiscovery()
      let content = try await discovery.content(for: .payment(.howToTap))
      try await discovery.presentContent(content, from: top)
      return "presented"
    } catch {
      return "unavailable"
    }
  }

  @MainActor
  private static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
    var top = scene?.windows.first(where: { $0.isKeyWindow })?.rootViewController ?? scene?.windows.first?.rootViewController
    while let presented = top?.presentedViewController { top = presented }
    return top
  }
}
