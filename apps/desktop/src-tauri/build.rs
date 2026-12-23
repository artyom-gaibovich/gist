fn main() {
    println!("cargo:rerun-if-changed=src/browser.m");
    println!("cargo:rustc-link-lib=framework=AppKit");
    println!("cargo:rerun-if-changed=src/microphone.m");
    cc::Build::new()
        .file("src/microphone.m")
        .file("src/browser.m")
        .flag("-fobjc-arc")
        .compile("microphone");
    println!("cargo:rustc-link-lib=framework=AVFoundation");
    println!("cargo:rustc-link-lib=framework=AudioToolbox");
    tauri_build::build()
}
