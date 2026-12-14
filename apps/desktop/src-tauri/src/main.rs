// 本番のビルドで、Windows のときに余計な端末の窓を出さない
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    readtree_lib::run()
}
