//
//  ShieldConfigurationExtension.swift
//  PhoenixShieldExtension
//
//  Created by Hezekiah Hopkins on 1/4/26.
//
//  Custom shield configuration that makes blocked apps show a full-screen
//  shield with NO dismiss option - like Opal does.
//

import ManagedSettings
import ManagedSettingsUI
import UIKit

class ShieldConfigurationExtension: ShieldConfigurationDataSource {
    
    override func configuration(shielding application: Application) -> ShieldConfiguration {
        // Return a shield with no secondary button - user MUST go back
        return ShieldConfiguration(
            backgroundBlurStyle: .systemUltraThinMaterialDark,
            backgroundColor: UIColor.black.withAlphaComponent(0.95),
            icon: UIImage(systemName: "flame.fill"),
            title: ShieldConfiguration.Label(
                text: "App Blocked 🔥",
                color: .white
            ),
            subtitle: ShieldConfiguration.Label(
                text: "Focus time is active. Stay on track!",
                color: UIColor.white.withAlphaComponent(0.8)
            ),
            primaryButtonLabel: ShieldConfiguration.Label(
                text: "Go Back",
                color: .white
            ),
            primaryButtonBackgroundColor: UIColor(red: 0.3, green: 0.6, blue: 1.0, alpha: 1.0),
            // NO secondary button - removes the bypass option entirely
            secondaryButtonLabel: nil
        )
    }
    
    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
        // Same shield for category-based blocking
        return configuration(shielding: application)
    }
    
    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
        return ShieldConfiguration(
            backgroundBlurStyle: .systemUltraThinMaterialDark,
            backgroundColor: UIColor.black.withAlphaComponent(0.95),
            icon: UIImage(systemName: "globe.badge.chevron.backward"),
            title: ShieldConfiguration.Label(
                text: "Website Blocked 🔥",
                color: .white
            ),
            subtitle: ShieldConfiguration.Label(
                text: "This website is blocked during focus time.",
                color: UIColor.white.withAlphaComponent(0.8)
            ),
            primaryButtonLabel: ShieldConfiguration.Label(
                text: "Go Back",
                color: .white
            ),
            primaryButtonBackgroundColor: UIColor(red: 0.3, green: 0.6, blue: 1.0, alpha: 1.0),
            secondaryButtonLabel: nil
        )
    }
    
    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration {
        return configuration(shielding: webDomain)
    }
}
