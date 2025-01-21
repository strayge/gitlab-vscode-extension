#!/bin/bash

# if IS_PRERELEASE is true or --prerelease flag is provided, we generate a pre-release
if [ "${IS_PRERELEASE}" == "true" ] || [ "$1" = "--prerelease" ]; then
  echo "IS_PRERELEASE=true" && echo "Publishing pre-release"
  npx vsce publish --pre-release --packagePath dist-desktop/*.vsix -p $AZURE_ACCESS_TOKEN
else
  echo "IS_PRERELEASE=false" && echo "Publishing main release"
  npx vsce publish --packagePath dist-desktop/*.vsix -p $AZURE_ACCESS_TOKEN
  npm run publish-ovsx -- dist-desktop/*.vsix -p $OPENVSX_ACCESS_TOKEN
fi
