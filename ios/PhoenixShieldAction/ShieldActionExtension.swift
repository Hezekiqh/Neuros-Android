//
//  ShieldActionExtension.swift
//  PhoenixShieldAction
//
//  Created by Hezekiah Hopkins on 1/4/26.
//
//  Handles button taps on the shield - always closes the app
//

import ManagedSettings

class ShieldActionExtension: ShieldActionDelegate {
    
    override func handle(action: ShieldAction, for application: ApplicationToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        // Always close - no way to bypass
        switch action {
        case .primaryButtonPressed:
            // "Go Back" button - close the app
            completionHandler(.close)
        case .secondaryButtonPressed:
            // We disabled this button, but just in case - still close
            completionHandler(.close)
        @unknown default:
            completionHandler(.close)
        }
    }
    
    override func handle(action: ShieldAction, for webDomain: WebDomainToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        // Always close for web domains too
        completionHandler(.close)
    }
    
    override func handle(action: ShieldAction, for category: ActivityCategoryToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        // Always close for categories
        completionHandler(.close)
    }
}
