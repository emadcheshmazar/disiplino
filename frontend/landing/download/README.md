# Place production download artifacts here before/after image build, or mount
# them onto the landing nginx root at /download/.
#
# Expected filenames linked from the marketing page:
#   disiplino.apk
#   disiplino-chrome-extension.zip
#
# Build sources:
#   APK:      frontend → npm run build:apk:release:prod
#   Extension: frontend → npm run build:extension
#              (zip at dist/disiplino-chrome-extension.zip)
